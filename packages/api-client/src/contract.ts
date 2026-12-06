/**
 * Runtime checks for API responses. TypeScript's generated types say what the server should send; these check what
 * it did send, before the UI uses it.
 *
 * A validator either returns a fresh value of its type or throws a {@link ContractViolation} naming the field that
 * failed, never its value: the message may reach a log or a screen, and the value may be webhook data. Objects keep only
 * the fields they declare, so a field the server adds later is ignored rather than passed on unchecked.
 */
export class ContractViolation extends Error {
  constructor(
    /** Where the check failed, such as `$.events[3].latestRun.status`. */
    readonly path: string,
    expected: string,
  ) {
    super(`${path} is not ${expected}`);
    this.name = "ContractViolation";
  }
}

export type Validator<T> = (value: unknown, path: string) => T;

/**
 * One validator per field of `T`, optional fields included, so a field added to the generated type fails to compile
 * until it is checked here too.
 */
export type FieldValidators<T> = { [K in keyof T]-?: Validator<T[K]> };

export const string: Validator<string> = (value, path) => {
  if (typeof value !== "string") {
    throw new ContractViolation(path, "a string");
  }
  return value;
};

export const boolean: Validator<boolean> = (value, path) => {
  if (typeof value !== "boolean") {
    throw new ContractViolation(path, "true or false");
  }
  return value;
};

export function matching(pattern: RegExp, description: string): Validator<string> {
  return (value, path) => {
    const text = string(value, path);
    if (!pattern.test(text)) {
      throw new ContractViolation(path, description);
    }
    return text;
  };
}

/** A UUID in its 8-4-4-4-12 form, in either case, as the backend accepts and sends it. */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uuid = matching(UUID_PATTERN, "a UUID");

/**
 * Milliseconds since the epoch for an ISO-8601 UTC instant as the backend writes it, with up to nine fraction digits
 * (2026-11-30T10:00:00.123456Z). ECMAScript defines Date parsing only for millisecond precision, so the fraction is
 * cut to three digits first; NaN if the text is no valid instant.
 */
export function parseInstant(instant: string): number {
  return Date.parse(instant.replace(/(\.\d{3})\d+Z$/, "$1Z"));
}

/** An ISO-8601 instant in UTC, such as 2026-11-30T10:00:00.123456Z, which is how the backend writes times. */
export const timestamp: Validator<string> = (value, path) => {
  const text = matching(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/,
    "an ISO-8601 UTC timestamp",
  )(value, path);
  if (Number.isNaN(parseInstant(text))) {
    throw new ContractViolation(path, "a valid timestamp");
  }
  return text;
};

export function integer(min: number, max: number = Number.MAX_SAFE_INTEGER): Validator<number> {
  return (value, path) => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) {
      throw new ContractViolation(path, `a whole number from ${String(min)} to ${String(max)}`);
    }
    return value;
  };
}

/** One of the values a `Record<T, true>` lists; the record makes the compiler check that every member is listed. */
export function oneOf<T extends string>(members: Record<T, true>): Validator<T> {
  const allowed = new Set<string>(Object.keys(members));
  return (value, path) => {
    if (typeof value !== "string" || !allowed.has(value)) {
      throw new ContractViolation(path, `one of ${[...allowed].join(", ")}`);
    }
    return value as T;
  };
}

/** `null`, or a value of the inner type. A required nullable field must be present: `undefined` is a violation. */
export function nullable<T>(inner: Validator<T>): Validator<T | null> {
  return (value, path) => (value === null ? null : inner(value, path));
}

/** An optional field: absent (`undefined`), or a value of the inner type. */
export function optional<T>(inner: Validator<T>): Validator<T | undefined> {
  return (value, path) => (value === undefined ? undefined : inner(value, path));
}

export function arrayOf<T>(item: Validator<T>): Validator<T[]> {
  return (value, path) => {
    if (!Array.isArray(value)) {
      throw new ContractViolation(path, "an array");
    }
    return value.map((element, index) => item(element, `${path}[${String(index)}]`));
  };
}

export function object<T>(fields: FieldValidators<T>): Validator<T> {
  return (value, path) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new ContractViolation(path, "an object");
    }
    const source = value as Record<string, unknown>;
    const checked: Record<string, unknown> = {};
    for (const key of Object.keys(fields)) {
      const validate = (fields as Record<string, Validator<unknown>>)[key];
      if (validate) {
        checked[key] = validate(
          Object.hasOwn(source, key) ? source[key] : undefined,
          `${path}.${key}`,
        );
      }
    }
    return checked as T;
  };
}
