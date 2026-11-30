import { z } from "zod";
import type { Schemas } from "@/lib/api/types";

/** The patterns the API checks (`CreateOperatorDto`). */
const E164 = /^\+[1-9]\d{7,14}$/;
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const optional = (max: number) =>
  z.string().trim().max(max, `Use ${max} characters or fewer.`);

/**
 * "Add operator" (`POST /admin/operators`): the company as staff know it,
 * and the administrator who is invited. The administrator completes the
 * rest of the profile and the documents after accepting.
 */
export const addOperatorSchema = z.object({
  legalName: z
    .string()
    .trim()
    .min(2, "Enter the registered company name.")
    .max(200, "Use 200 characters or fewer."),
  tradingName: optional(200),
  taxNumber: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (value) => value === "" || GSTIN.test(value),
      "Enter a valid 15-character GSTIN, for example 27AAPFU0939F1ZV.",
    ),
  registrationNumber: optional(50),
  contactPhone: z
    .string()
    .trim()
    .transform((value) => value.replace(/[\s-]/g, ""))
    .refine(
      (value) => value === "" || E164.test(value),
      "Use the international format, for example +919876543210.",
    ),
  contactName: z
    .string()
    .trim()
    .min(2, "Enter the administrator's name.")
    .max(200, "Use 200 characters or fewer."),
  email: z
    .string()
    .trim()
    .max(254, "Enter a valid email address.")
    .pipe(z.email("Enter a valid email address.")),
});

export type AddOperatorInput = z.input<typeof addOperatorSchema>;
export type AddOperatorValues = z.output<typeof addOperatorSchema>;

export const ADD_OPERATOR_FIELDS = [
  "legalName",
  "tradingName",
  "taxNumber",
  "registrationNumber",
  "contactPhone",
  "contactName",
  "email",
] as const satisfies readonly (keyof AddOperatorValues)[];

export const EMPTY_OPERATOR: AddOperatorInput = {
  legalName: "",
  tradingName: "",
  taxNumber: "",
  registrationNumber: "",
  contactPhone: "",
  contactName: "",
  email: "",
};

/** The request body: optional fields left empty are not sent. */
export function toCreateOperatorBody(
  values: AddOperatorValues,
): Schemas["CreateOperatorDto"] {
  return {
    legalName: values.legalName,
    contactName: values.contactName,
    email: values.email,
    ...(values.tradingName ? { tradingName: values.tradingName } : {}),
    ...(values.taxNumber ? { taxNumber: values.taxNumber } : {}),
    ...(values.registrationNumber
      ? { registrationNumber: values.registrationNumber }
      : {}),
    ...(values.contactPhone ? { contactPhone: values.contactPhone } : {}),
  };
}

/**
 * The operator a 409 names (`details` `operatorId`), when the email, GSTIN or
 * registration number is already registered to one.
 */
export function conflictingOperatorId(
  details: readonly { field?: string; issue: string }[],
): string | null {
  const id = details.find((detail) => detail.field === "operatorId")?.issue;
  return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}
