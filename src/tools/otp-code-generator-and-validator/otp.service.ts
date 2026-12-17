import { HmacSHA1, HmacSHA256, HmacSHA512, enc } from 'crypto-js';
import _ from 'lodash';
import { createToken } from '../token-generator/token-generator.service';

export {
  generateHOTP,
  hexToBytes,
  verifyHOTP,
  generateTOTP,
  verifyTOTP,
  buildKeyUri,
  generateSecret,
  base32toHex,
  getCounterFromTime,
  parseKeyUri,
  isBase32Secret,
  OTP_ALGORITHMS,
};

export type { OtpAlgorithm, KeyUriParams };

const OTP_ALGORITHMS = ['SHA1', 'SHA256', 'SHA512'] as const;
type OtpAlgorithm = typeof OTP_ALGORITHMS[number];

const hmacByAlgorithm = {
  SHA1: HmacSHA1,
  SHA256: HmacSHA256,
  SHA512: HmacSHA512,
};

function hexToBytes(hex: string) {
  return (hex.match(/.{1,2}/g) ?? []).map(char => Number.parseInt(char, 16));
}

function computeHMAC(message: string, key: string, algorithm: OtpAlgorithm = 'SHA1') {
  return hmacByAlgorithm[algorithm](enc.Hex.parse(message), enc.Hex.parse(base32toHex(key))).toString(enc.Hex);
}

function base32toHex(base32: string) {
  const base32Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  const bits = base32
    .toUpperCase() // Since base 32, we coerce lowercase to uppercase
    .replace(/=+$/, '')
    .split('')
    .map(value => base32Chars.indexOf(value).toString(2).padStart(5, '0'))
    .join('');

  const hex = (bits.match(/.{1,8}/g) ?? []).map(chunk => Number.parseInt(chunk, 2).toString(16).padStart(2, '0')).join('');

  return hex;
}

function generateHOTP({
  key,
  counter = 0,
  algorithm = 'SHA1',
  digits = 6,
}: {
  key: string
  counter?: number
  algorithm?: OtpAlgorithm
  digits?: number
}) {
  // Compute HMACdigest
  const digest = computeHMAC(counter.toString(16).padStart(16, '0'), key, algorithm);

  // Get byte array
  const bytes = hexToBytes(digest);

  // Truncate
  const offset = bytes[bytes.length - 1] & 0xF;
  const v
    = ((bytes[offset] & 0x7F) << 24)
    | ((bytes[offset + 1] & 0xFF) << 16)
    | ((bytes[offset + 2] & 0xFF) << 8)
    | (bytes[offset + 3] & 0xFF);

  const code = String(v % 10 ** digits).padStart(digits, '0');

  return code;
}

function verifyHOTP({
  token,
  key,
  window = 0,
  counter = 0,
}: {
  token: string
  key: string
  window?: number
  counter?: number
}) {
  for (let i = counter - window; i <= counter + window; ++i) {
    if (generateHOTP({ key, counter: i }) === token) {
      return true;
    }
  }

  return false;
}

function getCounterFromTime({ now, timeStep }: { now: number; timeStep: number }) {
  return Math.floor(now / 1000 / timeStep);
}

function generateTOTP({
  key,
  now = Date.now(),
  timeStep = 30,
  algorithm = 'SHA1',
  digits = 6,
}: {
  key: string
  now?: number
  timeStep?: number
  algorithm?: OtpAlgorithm
  digits?: number
}) {
  const counter = getCounterFromTime({ now, timeStep });

  return generateHOTP({ key, counter, algorithm, digits });
}

function verifyTOTP({
  key,
  token,
  window = 0,
  now = Date.now(),
  timeStep = 30,
}: {
  token: string
  key: string
  window?: number
  now?: number
  timeStep?: number
}) {
  const counter = getCounterFromTime({ now, timeStep });

  return verifyHOTP({ token, key, window, counter });
}

function buildKeyUri({
  secret,
  app = 'IT-Tools',
  account = 'demo-user',
  algorithm = 'SHA1',
  digits = 6,
  period = 30,
}: {
  secret: string
  app?: string
  account?: string
  algorithm?: string
  digits?: number
  period?: number
}) {
  const params = {
    issuer: app,
    secret,
    algorithm,
    digits,
    period,
  };

  const paramsString = _(params)
    .map((value, key) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');

  return `otpauth://totp/${encodeURIComponent(app)}:${encodeURIComponent(account)}?${paramsString}`;
}

function generateSecret() {
  return createToken({ length: 16, alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567' });
}

function isBase32Secret(value: string) {
  return /^[A-Z2-7]+=*$/.test(value.toUpperCase());
}

interface KeyUriParams {
  type: 'totp' | 'hotp'
  secret: string
  issuer?: string
  account?: string
  algorithm: OtpAlgorithm
  digits: number
  period: number
  counter?: number
}

function parseKeyUri(uri: string): KeyUriParams {
  const trimmed = uri.trim();
  const match = trimmed.match(/^otpauth:\/\/(totp|hotp)\/([^?]*)(?:\?(.*))?$/i);

  if (!match) {
    throw new Error('Not a valid otpauth:// URI');
  }

  const [, rawType, rawLabel, rawQuery = ''] = match;
  const type = rawType.toLowerCase() as 'totp' | 'hotp';
  const params = new URLSearchParams(rawQuery);

  const secret = (params.get('secret') ?? '').replace(/\s+/g, '').toUpperCase();
  if (!secret) {
    throw new Error('The otpauth URI has no secret');
  }
  if (!isBase32Secret(secret)) {
    throw new Error('The otpauth URI secret is not a base32 string');
  }

  const label = safeDecode(rawLabel);
  const separatorIndex = label.indexOf(':');
  const labelIssuer = separatorIndex >= 0 ? label.slice(0, separatorIndex).trim() : undefined;
  const account = (separatorIndex >= 0 ? label.slice(separatorIndex + 1) : label).trim() || undefined;
  const issuer = params.get('issuer')?.trim() || labelIssuer || undefined;

  const algorithm = (params.get('algorithm') ?? 'SHA1').toUpperCase().replace('-', '');
  if (!OTP_ALGORITHMS.includes(algorithm as OtpAlgorithm)) {
    throw new Error(`Unsupported algorithm: ${algorithm}`);
  }

  const digits = parseIntParam(params.get('digits'), { defaultValue: 6, min: 1 });
  if (digits < 6 || digits > 10) {
    throw new Error('Digits must be between 6 and 10');
  }

  const period = parseIntParam(params.get('period'), { defaultValue: 30, min: 1 });
  const counter = parseIntParam(params.get('counter'), { defaultValue: 0, min: 0 });

  return {
    type,
    secret: secret.replace(/=+$/, ''),
    issuer,
    account,
    algorithm: algorithm as OtpAlgorithm,
    digits,
    period,
    ...(type === 'hotp' ? { counter } : {}),
  };
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  }
  catch {
    return value;
  }
}

function parseIntParam(value: string | null, { defaultValue, min }: { defaultValue: number; min: number }) {
  if (value === null || value.trim() === '') {
    return defaultValue;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min) {
    throw new Error(`Invalid number: ${value}`);
  }

  return parsed;
}
