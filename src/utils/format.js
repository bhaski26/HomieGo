export const BENGALURU_NEIGHBOURHOODS = [
  "Koramangala",
  "HSR Layout",
  "Indiranagar",
  "Whitefield",
  "Bellandur",
  "Marathahalli",
  "Electronic City",
  "BTM Layout",
  "JP Nagar",
  "Jayanagar",
];

export const PROPERTY_TYPES = [
  { value: "shared_apartment", label: "Shared Apartment" },
  { value: "private_room", label: "Private Room" },
  { value: "shared_room", label: "Shared Room" },
  { value: "flatmate_vacancy", label: "Flatmate Vacancy" },
  { value: "pg", label: "Paying Guest (PG)" },
  { value: "studio", label: "Studio" },
];

export const FURNISHING_OPTIONS = [
  { value: "furnished", label: "Fully Furnished" },
  { value: "semi_furnished", label: "Semi-Furnished" },
  { value: "unfurnished", label: "Unfurnished" },
];

export const EXPENSE_CATEGORIES = [
  { value: "rent", label: "Rent" },
  { value: "electricity", label: "Electricity" },
  { value: "water", label: "Water" },
  { value: "internet", label: "Internet" },
  { value: "groceries", label: "Groceries" },
  { value: "gas", label: "Gas" },
  { value: "maintenance", label: "Maintenance" },
  { value: "household_supplies", label: "Household Supplies" },
  { value: "entertainment", label: "Entertainment" },
  { value: "other", label: "Other" },
];

export const AMENITIES_LIST = [
  "Wi-Fi",
  "Fiber Wi-Fi",
  "Power Backup",
  "Washing Machine",
  "AC",
  "Balcony",
  "Parking",
  "Gym",
  "Lift",
  "Security",
  "Modular Kitchen",
  "RO Water",
  "Geyser",
  "Work Desk",
];

export function formatMoney(amount, currency = "INR") {
  const num = Number(amount);
  if (Number.isNaN(num)) return `${currency} 0`;
  const locale = currency === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

export function formatLabel(value) {
  if (!value) return "—";
  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function evaluatePasswordStrength(password = "") {
  const checks = [
    { label: "At least 10 characters", ok: password.length >= 10 },
    { label: "Uppercase letter", ok: /[A-Z]/.test(password) },
    { label: "Lowercase letter", ok: /[a-z]/.test(password) },
    { label: "Number", ok: /\d/.test(password) },
    { label: "Special character", ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const score = checks.filter((c) => c.ok).length;
  const label = score <= 2 ? "Weak" : score <= 4 ? "Good" : "Strong";
  const tone = score <= 2 ? "error" : score <= 4 ? "warning" : "success";
  return { checks, score, percentage: (score / 5) * 100, label, tone };
}

export function initials(firstName = "", lastName = "") {
  const a = (firstName || "?").trim()[0] || "?";
  const b = (lastName || "").trim()[0] || "";
  return (a + b).toUpperCase();
}
