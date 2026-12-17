import { describe, expect, it } from 'vitest';
import {
  base32toHex,
  buildKeyUri,
  generateHOTP,
  generateTOTP,
  hexToBytes,
  parseKeyUri,
  verifyHOTP,
  verifyTOTP,
} from './otp.service';

describe('otp functions', () => {
  describe('hexToBytes', () => {
    it('convert an hexstring to a byte array', () => {
      expect(hexToBytes('1')).to.eql([1]);
      expect(hexToBytes('ffffff')).to.eql([255, 255, 255]);
      expect(hexToBytes('000000000')).to.eql([0, 0, 0, 0, 0]);
      expect(hexToBytes('a3218bcef89')).to.eql([163, 33, 139, 206, 248, 9]);
      expect(hexToBytes('063679ca')).toEqual([6, 54, 121, 202]);
      expect(hexToBytes('0102030405060708090a0b0c0d0e0f')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    });
  });
  describe('base32toHex', () => {
    it('convert a base32 to hex string', () => {
      expect(base32toHex('ABCDEF')).to.eql('00443205');
      expect(base32toHex('7777')).to.eql('ffff0f');
      expect(base32toHex('JBSWY3DPEHPK3PXP')).to.eql('48656c6c6f21deadbeef');
    });

    it('case does not matter', () => {
      expect(base32toHex('ABC')).to.eql(base32toHex('abc'));
    });
  });

  describe('generateHOTP', () => {
    it('generates HOTP codes for a given counter', () => {
      const key = 'JBSWY3DPEHPK3PXP';
      const hotpCodes = ['282760', '996554', '602287', '143627', '960129'];

      for (const [counter, code] of hotpCodes.entries()) {
        expect(generateHOTP({ key, counter })).to.eql(code);
      }
    });
  });

  describe('verifyHOTP', () => {
    it('validate hotp for a given secret', () => {
      const key = 'JBSWY3DPEHPK3PXP';
      const hotpCodes = ['282760', '996554', '602287', '143627', '960129'];

      for (const [counter, token] of hotpCodes.entries()) {
        expect(verifyHOTP({ token, key, counter, window: 0 })).to.eql(true);
      }

      expect(verifyHOTP({ token: 'INVALID', key })).to.eql(false);
    });

    it('does not validate hotp out of sync', () => {
      const key = 'JBSWY3DPEHPK3PXP';
      const token = '282760';

      expect(verifyHOTP({ token, key, counter: 5, window: 2 })).to.eql(false);
      expect(verifyHOTP({ token, key, counter: 5, window: 5 })).to.eql(true);
    });
  });

  describe('generateTOTP', () => {
    it('generates TOTP codes', () => {
      const key = 'JBSWY3DPEHPK3PXP';

      const codes = [
        { token: '282760', now: 0 },
        { token: '341128', now: 1465324707000 },
        { token: '089029', now: 1365324707000 },
      ];

      for (const { token, now } of codes) {
        expect(generateTOTP({ key, now })).to.eql(token);
      }
    });
  });

  describe('verifyTOTP', () => {
    it('verify TOTP in sync codes against a key', () => {
      const key = 'JBSWY3DPEHPK3PXP';

      const codes = [
        { token: '282760', now: 0 },
        { token: '341128', now: 1465324707000 },
        { token: '089029', now: 1365324707000 },
      ];

      for (const { token, now } of codes) {
        expect(verifyTOTP({ key, token, now })).to.eql(true);
      }
    });

    it('does not validate totp out of sync', () => {
      const key = 'JBSWY3DPEHPK3PXP';
      const token = '635183';
      const now = 1661266455000;

      expect(verifyTOTP({ key, token, now, window: 2 })).to.eql(true);
      expect(verifyTOTP({ key, token, now, window: 1 })).to.eql(false);
    });
  });

  describe('buildKeyUri', () => {
    it('build a key uri string', () => {
      expect(buildKeyUri({ secret: 'JBSWY3DPEHPK3PXP' })).to.eql(
        'otpauth://totp/IT-Tools:demo-user?issuer=IT-Tools&secret=JBSWY3DPEHPK3PXP&algorithm=SHA1&digits=6&period=30',
      );

      expect(
        buildKeyUri({
          secret: 'JBSWY3DPEHPK3PXP',
          app: 'app-name',
          account: 'account',
          algorithm: 'algo',
          digits: 7,
          period: 10,
        }),
      ).to.eql(
        'otpauth://totp/app-name:account?issuer=app-name&secret=JBSWY3DPEHPK3PXP&algorithm=algo&digits=7&period=10',
      );
    });
  });

  describe('generateTOTP with algorithm and digits (RFC 6238 test vectors)', () => {
    const keys = {
      SHA1: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
      SHA256: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA',
      SHA512: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNA',
    } as const;

    it('generates 8 digit codes for SHA1, SHA256 and SHA512', () => {
      expect(generateTOTP({ key: keys.SHA1, now: 59000, algorithm: 'SHA1', digits: 8 })).to.eql('94287082');
      expect(generateTOTP({ key: keys.SHA256, now: 59000, algorithm: 'SHA256', digits: 8 })).to.eql('46119246');
      expect(generateTOTP({ key: keys.SHA512, now: 59000, algorithm: 'SHA512', digits: 8 })).to.eql('90693936');

      expect(generateTOTP({ key: keys.SHA1, now: 1111111109000, algorithm: 'SHA1', digits: 8 })).to.eql('07081804');
      expect(generateTOTP({ key: keys.SHA256, now: 1111111109000, algorithm: 'SHA256', digits: 8 })).to.eql('68084774');
      expect(generateTOTP({ key: keys.SHA512, now: 1111111109000, algorithm: 'SHA512', digits: 8 })).to.eql('25091201');
    });

    it('keeps the 6 digit SHA1 default', () => {
      expect(generateTOTP({ key: keys.SHA1, now: 59000 })).to.eql('287082');
    });
  });

  describe('parseKeyUri', () => {
    it('reads the secret, issuer, account and parameters', () => {
      expect(
        parseKeyUri('otpauth://totp/ACME%20Co:john.doe@email.com?secret=HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ&issuer=ACME%20Co&algorithm=SHA256&digits=8&period=60'),
      ).to.eql({
        type: 'totp',
        secret: 'HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ',
        issuer: 'ACME Co',
        account: 'john.doe@email.com',
        algorithm: 'SHA256',
        digits: 8,
        period: 60,
      });
    });

    it('uses defaults when parameters are missing', () => {
      expect(parseKeyUri('otpauth://totp/alice?secret=jbswy3dpehpk3pxp')).to.eql({
        type: 'totp',
        secret: 'JBSWY3DPEHPK3PXP',
        issuer: undefined,
        account: 'alice',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
      });
    });

    it('takes the issuer from the label when there is no issuer parameter', () => {
      expect(parseKeyUri('otpauth://totp/GitHub:octocat?secret=JBSWY3DPEHPK3PXP')).to.include({ issuer: 'GitHub', account: 'octocat' });
    });

    it('keeps the counter of HOTP uris', () => {
      expect(parseKeyUri('otpauth://hotp/svc:bob?secret=JBSWY3DPEHPK3PXP&counter=5')).to.include({ type: 'hotp', counter: 5 });
    });

    it('accepts padded secrets and secrets with spaces', () => {
      expect(parseKeyUri('otpauth://totp/x?secret=JBSW%20Y3DP%3D%3D').secret).to.eql('JBSWY3DP');
    });

    it('rejects invalid uris', () => {
      expect(() => parseKeyUri('https://example.com')).toThrow('Not a valid otpauth:// URI');
      expect(() => parseKeyUri('otpauth://totp/x?issuer=a')).toThrow('no secret');
      expect(() => parseKeyUri('otpauth://totp/x?secret=not-base32!')).toThrow('base32');
      expect(() => parseKeyUri('otpauth://totp/x?secret=JBSWY3DP&algorithm=MD5')).toThrow('Unsupported algorithm');
      expect(() => parseKeyUri('otpauth://totp/x?secret=JBSWY3DP&digits=4')).toThrow('Digits');
      expect(() => parseKeyUri('otpauth://totp/x?secret=JBSWY3DP&period=abc')).toThrow('Invalid number');
    });
  });
});
