import { useState, useCallback, useRef } from 'react';
import { ZodType, ZodTypeDef } from 'zod';

export function isFieldEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  return false;
}

export function formatEmptyFieldError(label: string): string {
  return `${label} field cannot be empty`;
}

export function getRequiredFieldError<T extends Record<string, unknown>>(
  values: T,
  field: keyof T,
  requiredFields?: Partial<Record<keyof T, string>>
): string | undefined {
  const label = requiredFields?.[field];
  if (!label) return undefined;
  return isFieldEmpty(values[field]) ? formatEmptyFieldError(label) : undefined;
}

export function validateRequiredFields<T extends Record<string, unknown>>(
  values: T,
  requiredFields?: Partial<Record<keyof T, string>>
): Partial<Record<keyof T, string>> {
  const fieldErrors: Partial<Record<keyof T, string>> = {};
  if (!requiredFields) return fieldErrors;

  for (const key of Object.keys(requiredFields) as Array<keyof T>) {
    const error = getRequiredFieldError(values, key, requiredFields);
    if (error) {
      fieldErrors[key] = error;
    }
  }
  return fieldErrors;
}

export function areRequiredFieldsFilled<T extends Record<string, unknown>>(
  values: T,
  requiredFields?: Partial<Record<keyof T, string>>
): boolean {
  if (!requiredFields) return true;
  for (const key of Object.keys(requiredFields) as Array<keyof T>) {
    if (requiredFields[key] && isFieldEmpty(values[key])) {
      return false;
    }
  }
  return true;
}

export function trimTrailingSpacesInValues<T extends Record<string, unknown>>(values: T): {
  trimmed: T;
  changed: boolean;
} {
  let changed = false;
  const next: Record<string, unknown> = { ...values };
  for (const key of Object.keys(values)) {
    const val = values[key];
    if (typeof val === 'string') {
      const trimmedEnd = val.trimEnd();
      if (trimmedEnd !== val) {
        next[key] = trimmedEnd;
        changed = true;
      }
    }
  }
  return { trimmed: next as T, changed };
}

export interface UseZodFormOptions<T extends Record<string, unknown>> {
  schema: ZodType<unknown, ZodTypeDef, unknown>;
  initialValues: T;
  requiredFields?: Partial<Record<keyof T, string>>;
  fieldValidators?: Partial<{ [K in keyof T]: (value: T[K], values: T) => string | undefined }>;
  blurValidators?: Partial<{ [K in keyof T]: (value: T[K], values: T) => string | undefined }>;
  successFieldsOnBlur?: ReadonlyArray<keyof T>;
  onSubmit: (values: T) => Promise<void>;
}

export function useZodForm<T extends Record<string, unknown>>({
  schema,
  initialValues,
  requiredFields,
  fieldValidators,
  blurValidators,
  successFieldsOnBlur,
  onSubmit,
}: UseZodFormOptions<T>) {
  const [values, setValues] = useState<T>(initialValues);
  const valuesRef = useRef<T>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});
  const [successFields, setSuccessFields] = useState<Partial<Record<keyof T, boolean>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const setValue = useCallback(
    <K extends keyof T>(field: K, value: T[K]) => {
      const nextValues = { ...valuesRef.current, [field]: value };
      valuesRef.current = nextValues;
      setValues(nextValues);
      const validator = fieldValidators?.[field];
      const liveError = validator ? validator(value, nextValues) : undefined;
      setErrors((prev) => ({ ...prev, [field]: liveError }));
      setSuccessFields((prev) => {
        const nextSuccess: Partial<Record<keyof T, boolean>> = { ...prev, [field]: false };
        if (blurValidators) {
          for (const key of Object.keys(blurValidators) as Array<keyof T>) {
            if (
              key !== field &&
              prev[key] &&
              blurValidators[key]?.(nextValues[key], nextValues)
            ) {
              nextSuccess[key] = false;
            }
          }
        }
        return nextSuccess;
      });
      setSubmitError(null);
    },
    [fieldValidators, blurValidators]
  );

  const handleBlur = useCallback(
    <K extends keyof T>(field: K) => {
      let nextValues = valuesRef.current;
      const rawValue = nextValues[field];
      if (typeof rawValue === 'string') {
        const trimmedEnd = rawValue.trimEnd() as T[K];
        if (trimmedEnd !== rawValue) {
          nextValues = { ...nextValues, [field]: trimmedEnd };
          valuesRef.current = nextValues;
          setValues(nextValues);
        }
      }

      const currentValue = nextValues[field];
      const emptyError = getRequiredFieldError(nextValues, field, requiredFields);
      if (emptyError) {
        setErrors((prev) => ({ ...prev, [field]: emptyError }));
        setSuccessFields((prev) => ({ ...prev, [field]: false }));
        return;
      }

      const liveError = fieldValidators?.[field]?.(currentValue, nextValues);
      if (liveError) {
        setErrors((prev) => ({ ...prev, [field]: liveError }));
        setSuccessFields((prev) => ({ ...prev, [field]: false }));
        return;
      }

      const blurError = blurValidators?.[field]?.(currentValue, nextValues);
      if (blurError) {
        setErrors((prev) => ({ ...prev, [field]: blurError }));
        setSuccessFields((prev) => ({ ...prev, [field]: false }));
        return;
      }

      setErrors((prev) => ({ ...prev, [field]: undefined }));
      const shouldMarkSuccess =
        Boolean(successFieldsOnBlur?.includes(field)) && !isFieldEmpty(currentValue);
      setSuccessFields((prev) => ({ ...prev, [field]: shouldMarkSuccess }));
    },
    [requiredFields, fieldValidators, blurValidators, successFieldsOnBlur]
  );

  const reset = useCallback(() => {
    valuesRef.current = initialValues;
    setValues(initialValues);
    setErrors({});
    setSuccessFields({});
    setIsSubmitting(false);
    setSubmitError(null);
  }, [initialValues]);

  const handleSubmit = useCallback(async () => {
    setSubmitError(null);
    const { trimmed: currentValues, changed } = trimTrailingSpacesInValues(valuesRef.current);
    if (changed) {
      valuesRef.current = currentValues;
      setValues(currentValues);
    }

    // 1. Check required non-empty fields first so empty errors always match field labels
    const requiredErrors = validateRequiredFields(currentValues, requiredFields);

    // 2. Validate remaining constraints with Zod schema
    const result = schema.safeParse(currentValues);

    if (!result.success || Object.keys(requiredErrors).length > 0) {
      const fieldErrors: Partial<Record<keyof T, string>> = { ...requiredErrors };
      if (!result.success) {
        result.error.issues.forEach((issue) => {
          const field = issue.path[0] as keyof T;
          if (field && !fieldErrors[field]) {
            fieldErrors[field] = issue.message;
          }
        });
      }
      setErrors(fieldErrors);
      setSuccessFields((prev) => {
        const nextSuccess = { ...prev };
        for (const key of Object.keys(fieldErrors) as Array<keyof T>) {
          if (fieldErrors[key]) {
            nextSuccess[key] = false;
          }
        }
        return nextSuccess;
      });
      return;
    }

    // 3. Clear field errors and execute async submission
    setErrors({});
    setIsSubmitting(true);
    try {
      await onSubmit(result.data as T);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'An error occurred during submission';
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  }, [schema, requiredFields, onSubmit]);

  const isFormFilled = areRequiredFieldsFilled(values, requiredFields);

  return {
    values,
    errors,
    successFields,
    isFormFilled,
    isSubmitting,
    submitError,
    setSubmitError,
    setErrors,
    setValue,
    handleBlur,
    handleSubmit,
    reset,
  };
}
