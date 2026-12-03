import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  passwordSchema,
  validateNameLettersOnly,
  validateFullName,
  validateEmailLive,
  validateEmailField,
  validatePasswordField,
  validateConfirmPasswordField,
  getPasswordRequirementsStatus,
  getUnmetPasswordRequirements,
  getActivePasswordRequirement,
  hasSecondWordAfterFirst,
  normalizeFullName,
  NAME_LETTERS_ONLY_ERROR,
  NAME_MIN_WORDS_ERROR,
  NAME_LETTERS_ONLY_REGEX,
  EMAIL_LIVE_INVALID_ERROR,
} from '../src/utils/validation/auth.schemas';
import {
  isFieldEmpty,
  formatEmptyFieldError,
  getRequiredFieldError,
  validateRequiredFields,
  areRequiredFieldsFilled,
  trimTrailingSpacesInValues,
} from '../src/hooks/useZodForm';

export async function runAuthValidationTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    // 1. Password Schema Complexity
    const validPassword = passwordSchema.safeParse('SecurePass123!');
    if (!validPassword.success) {
      throw new Error(`Expected valid password to pass, got: ${JSON.stringify(validPassword.error.issues)}`);
    }

    const tooShort = passwordSchema.safeParse('Sh1!');
    if (tooShort.success) {
      throw new Error('Expected short password to fail');
    }

    const noUpper = passwordSchema.safeParse('password123!');
    if (noUpper.success) {
      throw new Error('Expected password without uppercase to fail');
    }

    const noNumber = passwordSchema.safeParse('PasswordOnly!');
    if (noNumber.success) {
      throw new Error('Expected password without number to fail');
    }

    const noSymbol = passwordSchema.safeParse('Password1234');
    if (noSymbol.success) {
      throw new Error('Expected password without symbol to fail');
    }

    // 2. Register Schema
    const validRegister = registerSchema.safeParse({
      name: 'Nkechi Obi',
      email: 'Nkechi@Example.COM ',
      role: 'TENANT',
      password: 'StrongPassword1@',
      confirmPassword: 'StrongPassword1@',
      phone: '+2348012345678',
    });
    if (!validRegister.success) {
      throw new Error(`Expected valid register payload to pass: ${JSON.stringify(validRegister.error.issues)}`);
    }
    // Verify email normalization
    if (validRegister.data.email !== 'nkechi@example.com') {
      throw new Error(`Expected email to be trimmed and lowercased, got ${validRegister.data.email}`);
    }

    // Register with mismatched passwords
    const mismatchedRegister = registerSchema.safeParse({
      name: 'Nkechi Obi',
      email: 'nkechi@example.com',
      role: 'TENANT',
      password: 'StrongPassword1@',
      confirmPassword: 'DifferentPassword2#',
    });
    if (mismatchedRegister.success) {
      throw new Error('Expected mismatched passwords to fail in registerSchema');
    }

    // Register with invalid role
    const invalidRoleRegister = registerSchema.safeParse({
      name: 'Nkechi Obi',
      email: 'nkechi@example.com',
      role: 'SUPERADMIN',
      password: 'StrongPassword1@',
      confirmPassword: 'StrongPassword1@',
    });
    if (invalidRoleRegister.success) {
      throw new Error('Expected invalid role to fail in registerSchema');
    }

    // 3. Login Schema
    const validLogin = loginSchema.safeParse({
      email: ' User@HouseRental.ng ',
      password: 'AnyPassword123',
    });
    if (!validLogin.success || validLogin.data.email !== 'user@houserental.ng') {
      throw new Error('Expected loginSchema to normalize email');
    }

    const invalidEmailLogin = loginSchema.safeParse({
      email: 'not-an-email',
      password: 'Password123',
    });
    if (invalidEmailLogin.success) {
      throw new Error('Expected invalid email to fail in loginSchema');
    }

    // 4. Forgot Password Schema
    const validForgot = forgotPasswordSchema.safeParse({ email: 'resident@abuja.ng' });
    if (!validForgot.success) {
      throw new Error('Expected valid forgot password email to pass');
    }

    // 5. Reset Password Schema
    const validReset = resetPasswordSchema.safeParse({
      token: 'rst_abc1234567890',
      newPassword: 'BrandNewPassword1#',
      confirmPassword: 'BrandNewPassword1#',
    });
    if (!validReset.success) {
      throw new Error('Expected valid reset password payload to pass');
    }

    const missingTokenReset = resetPasswordSchema.safeParse({
      token: '',
      newPassword: 'BrandNewPassword1#',
      confirmPassword: 'BrandNewPassword1#',
    });
    if (missingTokenReset.success) {
      throw new Error('Expected empty token to fail in resetPasswordSchema');
    }

    // 6. Whitespace-only Name should fail registerSchema
    const whitespaceNameRegister = registerSchema.safeParse({
      name: '   ',
      email: 'nkechi@example.com',
      role: 'TENANT',
      password: 'StrongPassword1@',
      confirmPassword: 'StrongPassword1@',
    });
    if (whitespaceNameRegister.success) {
      throw new Error('Expected whitespace-only name to fail in registerSchema');
    }

    // 7. Auth Client-Side Empty / Blur Validation Helpers
    if (!isFieldEmpty('') || !isFieldEmpty('   ') || isFieldEmpty('user@example.com')) {
      throw new Error('isFieldEmpty did not classify empty/whitespace vs populated strings properly');
    }

    if (formatEmptyFieldError('Email Address') !== 'Email Address field cannot be empty') {
      throw new Error('formatEmptyFieldError formatted message incorrectly');
    }

    const loginRequired = {
      email: 'Email Address',
      password: 'Password',
    };
    const loginEmailBlurErr = getRequiredFieldError(
      { email: '', password: '' },
      'email',
      loginRequired
    );
    if (loginEmailBlurErr !== 'Email Address field cannot be empty') {
      throw new Error(`Expected exact login email blur error, got: ${loginEmailBlurErr}`);
    }

    const loginPasswordBlurErr = getRequiredFieldError(
      { email: 'a@b.com', password: '   ' },
      'password',
      loginRequired
    );
    if (loginPasswordBlurErr !== 'Password field cannot be empty') {
      throw new Error(`Expected exact login password blur error, got: ${loginPasswordBlurErr}`);
    }

    const registerRequired = {
      name: 'Full Name',
      email: 'Email Address',
      password: 'Password',
      confirmPassword: 'Confirm Password',
    };
    const registerEmptyBlurPhone = getRequiredFieldError(
      {
        name: 'Chukwuma',
        email: 'c@example.com',
        phone: '',
        role: 'TENANT' as const,
        password: 'StrongPassword1@',
        confirmPassword: 'StrongPassword1@',
      },
      'phone',
      registerRequired
    );
    if (registerEmptyBlurPhone !== undefined) {
      throw new Error(`Expected optional phone field to allow empty blur, got: ${registerEmptyBlurPhone}`);
    }

    const registerSubmitErrors = validateRequiredFields(
      {
        name: '',
        email: '  ',
        phone: '',
        role: 'TENANT' as const,
        password: '',
        confirmPassword: '',
      },
      registerRequired
    );
    if (
      registerSubmitErrors.name !== 'Full Name field cannot be empty' ||
      registerSubmitErrors.email !== 'Email Address field cannot be empty' ||
      registerSubmitErrors.password !== 'Password field cannot be empty' ||
      registerSubmitErrors.confirmPassword !== 'Confirm Password field cannot be empty' ||
      registerSubmitErrors.phone !== undefined
    ) {
      throw new Error(
        `Unexpected register required field errors: ${JSON.stringify(registerSubmitErrors)}`
      );
    }

    const resetErrors = validateRequiredFields(
      { newPassword: '', confirmPassword: '   ' },
      { newPassword: 'New Password', confirmPassword: 'Confirm New Password' }
    );
    if (
      resetErrors.newPassword !== 'New Password field cannot be empty' ||
      resetErrors.confirmPassword !== 'Confirm New Password field cannot be empty'
    ) {
      throw new Error(`Unexpected reset password required errors: ${JSON.stringify(resetErrors)}`);
    }

    // 8. Real-Time & Schema Name Letters-Only Validation
    if (
      validateNameLettersOnly('Chukwuma Adebayo') !== undefined ||
      validateNameLettersOnly('Ada') !== undefined ||
      validateNameLettersOnly('') !== undefined
    ) {
      throw new Error('Expected alphabetic names (with spaces) to pass validateNameLettersOnly');
    }

    const invalidNameInputs = ['Chukwuma1', '123', 'Ada!', 'Obi-Wan', 'Dr. Obi', 'Chukwuma@'];
    for (const invalidName of invalidNameInputs) {
      if (validateNameLettersOnly(invalidName) !== NAME_LETTERS_ONLY_ERROR) {
        throw new Error(`Expected "${invalidName}" to return "${NAME_LETTERS_ONLY_ERROR}"`);
      }
      const parsed = registerSchema.safeParse({
        name: invalidName,
        email: 'nkechi@example.com',
        role: 'TENANT',
        password: 'StrongPassword1@',
        confirmPassword: 'StrongPassword1@',
      });
      if (parsed.success) {
        throw new Error(`Expected registerSchema to reject "${invalidName}"`);
      }
      const nameIssue = parsed.error.issues.find((i) => i.path[0] === 'name');
      if (!nameIssue || nameIssue.message !== NAME_LETTERS_ONLY_ERROR) {
        throw new Error(
          `Expected "${NAME_LETTERS_ONLY_ERROR}" for "${invalidName}", got: ${nameIssue?.message}`
        );
      }
    }

    if (NAME_LETTERS_ONLY_REGEX.test('9') || NAME_LETTERS_ONLY_REGEX.test('#')) {
      throw new Error('Expected key-level regex to reject digits and special characters');
    }

    // 9. Multi-Word Name (Min 2 Words + >3 Words Collection/Normalization)
    if (
      hasSecondWordAfterFirst('Chukwuma') ||
      hasSecondWordAfterFirst('Chukwuma ') ||
      hasSecondWordAfterFirst('  Ada   ')
    ) {
      throw new Error('Expected single-word / trailing-space names to fail hasSecondWordAfterFirst');
    }

    if (
      !hasSecondWordAfterFirst('Chukwuma Adebayo') ||
      !hasSecondWordAfterFirst('Chukwuma Emeka Oluwaseun Adebayo')
    ) {
      throw new Error('Expected multi-word names to pass hasSecondWordAfterFirst');
    }

    for (const oneWord of ['Chukwuma', 'Chukwuma ', '  Ada  ']) {
      if (validateFullName(oneWord) !== NAME_MIN_WORDS_ERROR) {
        throw new Error(`Expected "${oneWord}" to trigger "${NAME_MIN_WORDS_ERROR}"`);
      }
      const parsed = registerSchema.safeParse({
        name: oneWord,
        email: 'nkechi@example.com',
        role: 'TENANT',
        password: 'StrongPassword1@',
        confirmPassword: 'StrongPassword1@',
      });
      if (parsed.success) {
        throw new Error(`Expected registerSchema to reject single-word name "${oneWord}"`);
      }
      const nameIssue = parsed.error.issues.find((i) => i.path[0] === 'name');
      if (!nameIssue || nameIssue.message !== NAME_MIN_WORDS_ERROR) {
        throw new Error(`Expected "${NAME_MIN_WORDS_ERROR}" for "${oneWord}", got: ${nameIssue?.message}`);
      }
    }

    // 4+ words (first, multiple middle names, last) collected and normalized
    const fourPlusWordsInput = '  Chukwuma   Emeka  Oluwaseun   Babatunde   Adebayo  ';
    const expectedNormalized = 'Chukwuma Emeka Oluwaseun Babatunde Adebayo';
    if (normalizeFullName(fourPlusWordsInput) !== expectedNormalized) {
      throw new Error('Expected normalizeFullName to trim and collapse internal spaces');
    }
    if (validateFullName(fourPlusWordsInput) !== undefined) {
      throw new Error('Expected 4+ word alphabetic name to pass validateFullName');
    }
    const fourPlusParsed = registerSchema.safeParse({
      name: fourPlusWordsInput,
      email: 'nkechi@example.com',
      role: 'TENANT',
      password: 'StrongPassword1@',
      confirmPassword: 'StrongPassword1@',
    });
    if (!fourPlusParsed.success || fourPlusParsed.data.name !== expectedNormalized) {
      throw new Error('Expected registerSchema to collect and normalize 4+ word full name');
    }

    // 10. Trailing Space Trimming & Blur Success Validators
    const trimResult = trimTrailingSpacesInValues({
      name: 'Chukwuma Adebayo   ',
      email: 'nkechi@example.com  ',
      password: 'StrongPassword1@   ',
      phone: '   ',
    });
    if (
      !trimResult.changed ||
      trimResult.trimmed.name !== 'Chukwuma Adebayo' ||
      trimResult.trimmed.email !== 'nkechi@example.com' ||
      trimResult.trimmed.password !== 'StrongPassword1@' ||
      trimResult.trimmed.phone !== ''
    ) {
      throw new Error(`trimTrailingSpacesInValues failed: ${JSON.stringify(trimResult)}`);
    }

    if (
      validateEmailField('nkechi@example.com') !== undefined ||
      validateEmailField('bad-email') === undefined
    ) {
      throw new Error('validateEmailField did not distinguish valid vs invalid emails');
    }

    if (
      validatePasswordField('StrongPassword1@') !== undefined ||
      validatePasswordField('weak') === undefined
    ) {
      throw new Error('validatePasswordField did not distinguish strong vs weak passwords');
    }

    if (
      validateConfirmPasswordField('StrongPassword1@', 'StrongPassword1@') !== undefined ||
      validateConfirmPasswordField('Mismatch1@', 'StrongPassword1@') !== 'Passwords do not match'
    ) {
      throw new Error('validateConfirmPasswordField did not check password match properly');
    }

    // 11. Real-Time Email Validation on Create Account
    for (const partialEmail of ['n', 'nkechi', 'nkechi@', '@gmail.com', 'n @g.com', 'n@b@c']) {
      if (validateEmailLive(partialEmail) !== EMAIL_LIVE_INVALID_ERROR) {
        throw new Error(
          `Expected "${partialEmail}" to return "${EMAIL_LIVE_INVALID_ERROR}", got: ${validateEmailLive(partialEmail)}`
        );
      }
    }

    for (const domainStartedEmail of ['n@g', 'nkechi@gmail', 'nkechi@gmail.com']) {
      if (validateEmailLive(domainStartedEmail) !== undefined) {
        throw new Error(
          `Expected live email error to stop once domain starts ("${domainStartedEmail}"), got: ${validateEmailLive(domainStartedEmail)}`
        );
      }
    }

    if (validateEmailLive('') !== undefined) {
      throw new Error('Expected empty string to defer to empty-field blur/submit validation');
    }

    // 12. Create Account Button Enabled Only When Required Fields Filled
    if (
      areRequiredFieldsFilled(
        {
          name: '',
          email: '',
          phone: '',
          role: 'TENANT' as const,
          password: '',
          confirmPassword: '',
        },
        registerRequired
      )
    ) {
      throw new Error('Expected empty form to report unfilled');
    }

    if (
      areRequiredFieldsFilled(
        {
          name: 'Chukwuma Adebayo',
          email: 'nkechi@example.com',
          phone: '08012345678',
          role: 'TENANT' as const,
          password: 'StrongPassword1@',
          confirmPassword: '   ',
        },
        registerRequired
      )
    ) {
      throw new Error('Expected form missing confirmPassword (or whitespace-only) to remain disabled');
    }

    if (
      !areRequiredFieldsFilled(
        {
          name: 'Chukwuma Adebayo',
          email: 'nkechi@example.com',
          phone: '',
          role: 'TENANT' as const,
          password: 'StrongPassword1@',
          confirmPassword: 'StrongPassword1@',
        },
        registerRequired
      )
    ) {
      throw new Error('Expected form to report filled once all required fields have data (even with optional phone empty)');
    }

    // 13. Password Requirements Checklist Order & Real-Time Unmet Filtering
    const emptyReqs = getPasswordRequirementsStatus('');
    const expectedLabels = [
      'Password must contain a lowercase letter',
      'Password must contain an uppercase letter',
      'Password must contain a number',
      'Password must contain a special character(#@>^)',
      'Minimum Of 8 Characters',
    ];
    if (
      emptyReqs.length !== expectedLabels.length ||
      emptyReqs.some((r, idx) => r.label !== expectedLabels[idx] || r.met)
    ) {
      throw new Error(`Unexpected empty password requirements: ${JSON.stringify(emptyReqs)}`);
    }

    const partialUnmet = getUnmetPasswordRequirements('Abc123#');
    if (partialUnmet.length !== 1 || partialUnmet[0].key !== 'minLength') {
      throw new Error(`Expected only length requirement left at the end, got: ${JSON.stringify(partialUnmet)}`);
    }

    const longLowerOnly = getUnmetPasswordRequirements('abcdefgh');
    if (
      longLowerOnly.some((r) => r.key === 'minLength' || r.key === 'lowercase') ||
      longLowerOnly.map((r) => r.key).join(',') !== 'uppercase,number,specialChar'
    ) {
      throw new Error(`Expected met length & lowercase hidden while other unmet rules remain: ${JSON.stringify(longLowerOnly)}`);
    }

    const fullUnmet = getUnmetPasswordRequirements('Abcd1234^');
    if (fullUnmet.length !== 0) {
      throw new Error(`Expected all requirements hidden once satisfied: ${JSON.stringify(fullUnmet)}`);
    }

    // 14. Single Active Password Requirement (Hidden by Default, One at a Time)
    if (getActivePasswordRequirement('') !== null) {
      throw new Error('Expected password requirement to be hidden by default when empty');
    }
    if (getActivePasswordRequirement('A')?.key !== 'lowercase') {
      throw new Error('Expected lowercase requirement first when typing without lowercase');
    }
    if (getActivePasswordRequirement('Aa')?.key !== 'number') {
      throw new Error('Expected number requirement alone once lowercase & uppercase are met');
    }
    if (getActivePasswordRequirement('Aa1')?.key !== 'specialChar') {
      throw new Error('Expected special character requirement alone next');
    }
    if (getActivePasswordRequirement('Aa1#')?.key !== 'minLength') {
      throw new Error('Expected 8-char length requirement alone last');
    }
    if (getActivePasswordRequirement('Aa1#bcde') !== null) {
      throw new Error('Expected length requirement to hide once all 8 chars & rules are met');
    }

    // 15. 6-Digit Email Verification Code Validation
    if (!verifyEmailSchema.safeParse({ code: '482910' }).success) {
      throw new Error('Expected valid 6-digit verification code to pass');
    }
    if (verifyEmailSchema.safeParse({ code: '12345' }).success) {
      throw new Error('Expected 5-digit code to fail validation');
    }
    if (verifyEmailSchema.safeParse({ code: '12345a' }).success) {
      throw new Error('Expected non-numeric code to fail validation');
    }
    if (verifyEmailSchema.safeParse({ code: '' }).success) {
      throw new Error('Expected empty verification code to fail validation');
    }

    return { name: 'Form Validation & Zod Auth Schemas', passed: true };
  } catch (err) {
    return { name: 'Form Validation & Zod Auth Schemas', passed: false, error: (err as Error).message };
  }
}
