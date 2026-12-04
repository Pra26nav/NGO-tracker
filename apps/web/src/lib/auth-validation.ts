const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

const USERNAME_NON_EMAIL_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,63}$/;

export const APPROVED_EXACT_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.in",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "zoho.com",
  "zohomail.in",
  "aol.com",
  "gmx.com",
  "rediffmail.com",
]);

export const APPROVED_MULTI_SUFFIXES = [
  ".ac.in",
  ".gov.in",
  ".edu.in",
  ".co.in",
  ".org.in",
  ".nic.in",
  ".res.in",
];

const BARE_INSTITUTIONAL_DOMAINS = new Set(
  APPROVED_MULTI_SUFFIXES.map((s) => s.replace(/^\./, ""))
);

export const APPROVED_TOP_LEVEL_SUFFIXES = [".org", ".edu", ".in"];

export const BLOCKED_FAKE_OR_DISPOSABLE_DOMAINS = new Set([
  "cmail.com",
  "cmail.org",
  "tempmail.com",
  "tempmail.org",
  "temp-mail.com",
  "temp-mail.org",
  "temp-mail.io",
  "mailinator.com",
  "10minutemail.com",
  "10minmail.com",
  "guerrillamail.com",
  "guerrillamailblock.com",
  "yopmail.com",
  "throwawaymail.com",
  "trashmail.com",
  "fakeinbox.com",
  "getnada.com",
  "dispostable.com",
  "maildrop.cc",
  "sharklasers.com",
  "example.com",
  "example.org",
  "test.com",
  "invalid.com",
]);

const BLOCKED_FAKE_SLD_KEYWORDS = new Set([
  "cmail",
  "tempmail",
  "temp-mail",
  "mailinator",
  "10minutemail",
  "10minmail",
  "guerrillamail",
  "yopmail",
  "throwaway",
  "trashmail",
  "fakeinbox",
  "dispostable",
  "maildrop",
  "sharklasers",
]);

export function validateEmailDomain(email: string): { valid: boolean; error?: string } {
  const clean = (email || "").trim();
  if (!clean || !EMAIL_REGEX.test(clean)) {
    return {
      valid: false,
      error:
        "Please enter a valid email address using a legitimate domain (such as @gmail.com, @outlook.com, .org, .in, .edu).",
    };
  }

  const domain = clean.split("@")[1].toLowerCase();
  const sld = domain.split(".")[0];

  for (const blocked of Array.from(BLOCKED_FAKE_OR_DISPOSABLE_DOMAINS)) {
    if (domain === blocked || domain.endsWith(`.${blocked}`)) {
      return {
        valid: false,
        error: `Email domain '@${domain}' is not permitted. Only legitimate email domains (such as @gmail.com, @outlook.com, @yahoo.com, @proton.me, .org, .in, .edu, .ac.in, .gov.in, .co.in) are accepted.`,
      };
    }
  }

  if (BLOCKED_FAKE_SLD_KEYWORDS.has(sld)) {
    return {
      valid: false,
      error: `Email domain '@${domain}' is not permitted. Only legitimate email domains (such as @gmail.com, @outlook.com, @yahoo.com, @proton.me, .org, .in, .edu, .ac.in, .gov.in, .co.in) are accepted.`,
    };
  }

  if (APPROVED_EXACT_DOMAINS.has(domain)) {
    return { valid: true };
  }

  if (!BARE_INSTITUTIONAL_DOMAINS.has(domain)) {
    for (const suffix of APPROVED_MULTI_SUFFIXES) {
      if (domain.endsWith(suffix) && domain.length > suffix.length + 1) {
        return { valid: true };
      }
    }
    for (const suffix of APPROVED_TOP_LEVEL_SUFFIXES) {
      if (domain.endsWith(suffix) && domain.length > suffix.length + 1) {
        return { valid: true };
      }
    }
  }

  return {
    valid: false,
    error: `Email domain '@${domain}' is not approved. Only legitimate email domains (such as @gmail.com, @outlook.com, @yahoo.com, @proton.me, .org, .in, .edu, .ac.in, .gov.in, .co.in) are accepted.`,
  };
}

export function validateUsernameIdentifier(userId: string): { valid: boolean; error?: string } {
  const clean = (userId || "").trim();
  if (!clean) {
    return { valid: false, error: "Please enter a Username or User ID." };
  }
  if (clean.includes("@")) {
    return validateEmailDomain(clean);
  }
  if (!USERNAME_NON_EMAIL_REGEX.test(clean)) {
    return {
      valid: false,
      error:
        "Username must be 3–64 characters using letters, numbers, dots, underscores, or hyphens (or a legitimate email).",
    };
  }
  return { valid: true };
}

export interface PasswordRuleStatus {
  id: "length" | "upper" | "lower" | "digit" | "special";
  label: string;
  met: boolean;
}

export interface PasswordStrengthResult {
  isValid: boolean;
  score: number;
  label: "WEAK" | "FAIR" | "GOOD" | "STRONG";
  rules: PasswordRuleStatus[];
  error?: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const pw = password || "";
  const rules: PasswordRuleStatus[] = [
    { id: "length", label: "At least 8 characters", met: pw.length >= 8 },
    { id: "upper", label: "At least 1 uppercase letter (A-Z)", met: /[A-Z]/.test(pw) },
    { id: "lower", label: "At least 1 lowercase letter (a-z)", met: /[a-z]/.test(pw) },
    { id: "digit", label: "At least 1 number (0-9)", met: /[0-9]/.test(pw) },
    { id: "special", label: "At least 1 special character (!@#$...)", met: /[^A-Za-z0-9\s]/.test(pw) },
  ];

  const metCount = rules.filter((r) => r.met).length;
  const isValid = metCount === rules.length;
  const label: PasswordStrengthResult["label"] =
    isValid ? "STRONG" : metCount >= 4 ? "GOOD" : metCount >= 2 ? "FAIR" : "WEAK";

  const missingLabels = rules.filter((r) => !r.met).map((r) => r.label.toLowerCase());
  return {
    isValid,
    score: metCount,
    label,
    rules,
    error: isValid ? undefined : `Password requirements not met: ${missingLabels.join(", ")}.`,
  };
}

export type ImportProviderId = "google" | "microsoft" | "github" | "linkedin";

export function generateRoleUserId(role: "DONOR" | "NGO", seedHandle?: string): string {
  const prefix = role === "DONOR" ? "USR-DONOR" : "USR-NGO";
  if (seedHandle) {
    const cleaned = seedHandle
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8);
    if (cleaned.length >= 2) {
      const rand2 = Math.floor(10 + Math.random() * 90);
      return `${prefix}-${cleaned}-${rand2}`;
    }
  }
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${digits}`;
}

export function buildProviderAutofill(params: {
  provider: ImportProviderId;
  handleOrEmail: string;
  overrideEmail?: string;
  role: "DONOR" | "NGO";
}): {
  ok: boolean;
  userId?: string;
  email?: string;
  fullName?: string;
  error?: string;
} {
  const rawInput = (params.handleOrEmail || "").trim();
  const rawOverrideEmail = (params.overrideEmail || "").trim();

  if (!rawInput && !rawOverrideEmail) {
    return {
      ok: false,
      error: "Please enter your account handle or email to import.",
    };
  }

  let normalizedHandle = rawInput;
  if (params.provider === "github") {
    normalizedHandle = normalizedHandle
      .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
      .replace(/^@/, "")
      .split("/")[0]
      .trim();
  } else if (params.provider === "linkedin") {
    normalizedHandle = normalizedHandle
      .replace(/^https?:\/\/([a-z]+\.)?linkedin\.com\/in\//i, "")
      .replace(/^https?:\/\/([a-z]+\.)?linkedin\.com\/company\//i, "")
      .replace(/^@/, "")
      .split(/[/?#]/)[0]
      .trim();
  } else {
    normalizedHandle = normalizedHandle.replace(/^@/, "").trim();
  }

  let resolvedEmail = rawOverrideEmail;
  let handleForId = normalizedHandle;

  if (normalizedHandle.includes("@")) {
    resolvedEmail = resolvedEmail || normalizedHandle;
    handleForId = normalizedHandle.split("@")[0];
  } else if (!resolvedEmail) {
    const cleanLocal = handleForId.toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (!cleanLocal) {
      return { ok: false, error: "Could not derive a valid handle from the entered value." };
    }
    if (params.provider === "google") {
      resolvedEmail = `${cleanLocal}@gmail.com`;
    } else if (params.provider === "microsoft") {
      resolvedEmail = `${cleanLocal}@outlook.com`;
    } else {
      return {
        ok: false,
        error: "Please also enter your verified email address (e.g. @gmail.com, @outlook.com, .org, .in).",
      };
    }
  }

  const emailCheck = validateEmailDomain(resolvedEmail);
  if (!emailCheck.valid) {
    return { ok: false, error: emailCheck.error };
  }

  const generatedUserId = generateRoleUserId(params.role, handleForId);
  const uidCheck = validateUsernameIdentifier(generatedUserId);
  if (!uidCheck.valid) {
    return { ok: false, error: uidCheck.error };
  }

  const cleanDisplayName = handleForId
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");

  return {
    ok: true,
    userId: generatedUserId,
    email: resolvedEmail.toLowerCase(),
    fullName: cleanDisplayName || undefined,
  };
}
