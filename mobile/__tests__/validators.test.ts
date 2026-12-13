import { passwordScore, validateEmail, validateFullName, validatePassword } from '../src/lib/validators';

describe('validators (mirror web rules)', () => {
  test('accepts only school student e-mails (and the shared admin account)', () => {
    expect(validateEmail('ali.veli@stu.fsm.edu.tr')).toBe('');
    expect(validateEmail('ALI@STU.FSM.EDU.TR')).toBe('');
    expect(validateEmail('infsmvu@gmail.com')).toBe('');
    expect(validateEmail('x@gmail.com')).not.toBe('');
    expect(validateEmail('x@fsm.edu.tr')).not.toBe('');
    expect(validateEmail('')).not.toBe('');
    expect(validateEmail('nodomain')).not.toBe('');
  });
  test('password needs 8+ chars with letters and digits', () => {
    expect(validatePassword('Fsm12345')).toBe('');
    expect(validatePassword('short1')).not.toBe('');
    expect(validatePassword('onlyletters')).not.toBe('');
    expect(validatePassword('12345678')).not.toBe('');
    expect(validatePassword('a1'.repeat(40))).not.toBe('');
  });
  test('full name needs a first and last name', () => {
    expect(validateFullName('Elif Kaya')).toBe('');
    expect(validateFullName('Elif')).not.toBe('');
  });
  test('password score grows with variety', () => {
    expect(passwordScore('abc')).toBeLessThan(passwordScore('Abcdef1!x'));
  });
});
