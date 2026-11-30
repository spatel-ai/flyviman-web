import { describe, expect, it } from "vitest";
import {
  addOperatorSchema,
  conflictingOperatorId,
  EMPTY_OPERATOR,
  toCreateOperatorBody,
} from "./add-operator-schema";

const VALID = {
  ...EMPTY_OPERATOR,
  legalName: "Coastal Rotors Private Limited",
  contactName: "Meera Nair",
  email: "meera@coastalrotors.in",
};

function issuePaths(values: Record<string, string>): string[] {
  const result = addOperatorSchema.safeParse(values);
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.path.join("."));
}

describe("addOperatorSchema", () => {
  it("needs the legal name and the administrator's name and email only", () => {
    expect(issuePaths(VALID)).toEqual([]);
    expect(issuePaths(EMPTY_OPERATOR).sort()).toEqual([
      "contactName",
      "email",
      "legalName",
    ]);
  });

  it("checks the GSTIN format as the API does, ignoring case and spaces around it", () => {
    expect(issuePaths({ ...VALID, taxNumber: "not-a-gstin" })).toEqual([
      "taxNumber",
    ]);
    const parsed = addOperatorSchema.parse({
      ...VALID,
      taxNumber: " 32abcde1234f1z5 ",
    });
    expect(parsed.taxNumber).toBe("32ABCDE1234F1Z5");
  });

  it("takes the company phone with spaces, in international format", () => {
    expect(issuePaths({ ...VALID, contactPhone: "4842001234" })).toEqual([
      "contactPhone",
    ]);
    expect(
      addOperatorSchema.parse({ ...VALID, contactPhone: "+91 484 200 1234" })
        .contactPhone,
    ).toBe("+914842001234");
  });

  it("keeps to the API's lengths", () => {
    expect(
      issuePaths({ ...VALID, registrationNumber: "x".repeat(51) }),
    ).toEqual(["registrationNumber"]);
    expect(issuePaths({ ...VALID, legalName: "x".repeat(201) })).toEqual([
      "legalName",
    ]);
  });
});

describe("toCreateOperatorBody", () => {
  it("leaves out the optional fields left empty", () => {
    expect(toCreateOperatorBody(addOperatorSchema.parse(VALID))).toEqual({
      legalName: "Coastal Rotors Private Limited",
      contactName: "Meera Nair",
      email: "meera@coastalrotors.in",
    });
  });

  it("sends the optional fields given", () => {
    const body = toCreateOperatorBody(
      addOperatorSchema.parse({
        ...VALID,
        tradingName: "Coastal Rotors",
        taxNumber: "32ABCDE1234F1Z5",
        registrationNumber: "U62100KL2019PTC041",
        contactPhone: "+914842001234",
      }),
    );
    expect(body).toMatchObject({
      tradingName: "Coastal Rotors",
      taxNumber: "32ABCDE1234F1Z5",
      registrationNumber: "U62100KL2019PTC041",
      contactPhone: "+914842001234",
    });
  });
});

describe("conflictingOperatorId", () => {
  it("reads the operator a 409 names, and nothing else", () => {
    const id = "0b0f5c1e-1111-4222-8333-444455556666";
    expect(
      conflictingOperatorId([
        { field: "taxNumber", issue: "is already registered" },
        { field: "operatorId", issue: id },
      ]),
    ).toBe(id);
    expect(
      conflictingOperatorId([{ field: "email", issue: "is already in use" }]),
    ).toBeNull();
    expect(
      conflictingOperatorId([{ field: "operatorId", issue: "../../x" }]),
    ).toBeNull();
  });
});
