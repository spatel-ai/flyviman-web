"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { applyApiError } from "@/lib/api/messages";
import { queryKeys } from "@/lib/api/query-keys";
import type { Schemas } from "@/lib/api/types";
import { useAttemptKey } from "@/lib/idempotency";
import {
  ADD_OPERATOR_FIELDS,
  addOperatorSchema,
  type AddOperatorInput,
  type AddOperatorValues,
  conflictingOperatorId,
  EMPTY_OPERATOR,
  toCreateOperatorBody,
} from "./add-operator-schema";

// Every operator list and detail query sits under this prefix.
const OPERATOR_QUERIES = queryKeys.adminOperators({}).slice(0, 2);

/** Where a 409 puts its message: the field already registered elsewhere. */
const TAKEN: Partial<Record<string, keyof AddOperatorValues>> = {
  email: "email",
  taxNumber: "taxNumber",
  registrationNumber: "registrationNumber",
};

const TAKEN_MESSAGES: Record<string, string> = {
  email: "An account with this email already exists.",
  taxNumber: "An operator with this GSTIN is already registered.",
  registrationNumber:
    "An operator with this registration number is already registered.",
};

/**
 * "Add operator" on the operators list, for operations and super
 * administrators (CR-3 F2). The API creates the operator in draft and emails
 * its administrator an invitation; the page then opens the new operator.
 */
export function AddOperatorDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-10">Add operator</Button>
      </DialogTrigger>
      <DialogContent
        title="Add operator"
        description="We'll email the operator's administrator an invitation link that works once, for 72 hours."
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
      >
        {/* Mounted only while open, so the form starts empty each time. */}
        <OperatorForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function OperatorForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const attempt = useAttemptKey();
  const [formError, setFormError] = useState<string | null>(null);
  const [existing, setExisting] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AddOperatorInput, unknown, AddOperatorValues>({
    resolver: zodResolver(addOperatorSchema),
    defaultValues: EMPTY_OPERATOR,
  });

  async function onSubmit(values: AddOperatorValues) {
    setFormError(null);
    setExisting(null);
    const body = toCreateOperatorBody(values);
    try {
      const { data } = await apiFetch<Schemas["AdminOperatorDetailDto"]>(
        "admin/operators",
        {
          method: "POST",
          body,
          headers: { "Idempotency-Key": attempt.keyFor(body) },
        },
      );
      attempt.rotate();
      void queryClient.invalidateQueries({ queryKey: OPERATOR_QUERIES });
      toast({
        title: "Operator added",
        description: `Invitation sent to ${data.contactEmail}.`,
        tone: "success",
      });
      onDone();
      router.push(`/admin/operators/${data.id}`);
    } catch (error) {
      // Only a lost answer keeps the key, so a retry cannot add it twice.
      if (!(error instanceof ApiError && error.status === 0)) attempt.rotate();
      if (
        error instanceof ApiError &&
        (error.code === "USER_ALREADY_EXISTS" ||
          error.code === "OPERATOR_ALREADY_EXISTS")
      ) {
        for (const detail of error.details) {
          const field = detail.field ? TAKEN[detail.field] : undefined;
          if (field) {
            setError(field, {
              type: "server",
              message: TAKEN_MESSAGES[field],
            });
          }
        }
        setExisting(conflictingOperatorId(error.details));
        return;
      }
      setFormError(applyApiError(error, setError, ADD_OPERATOR_FIELDS));
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="flex flex-col gap-4"
    >
      <FormAlert message={formError} />
      {existing ? (
        <p role="status" className="text-body-sm">
          <Link
            href={`/admin/operators/${existing}`}
            className="text-accent hover:underline"
          >
            Open the operator already registered
          </Link>
        </p>
      ) : null}
      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className="mb-2 text-body-sm font-medium">Company</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Legal name"
            autoComplete="off"
            className="h-10"
            error={errors.legalName?.message}
            {...register("legalName")}
          />
          <Input
            label="Trading name (optional)"
            autoComplete="off"
            className="h-10"
            error={errors.tradingName?.message}
            {...register("tradingName")}
          />
          <Input
            label="GSTIN (optional)"
            autoComplete="off"
            className="h-10"
            error={errors.taxNumber?.message}
            {...register("taxNumber")}
          />
          <Input
            label="Registration number (optional)"
            hint="The company identification number (CIN)."
            autoComplete="off"
            className="h-10"
            error={errors.registrationNumber?.message}
            {...register("registrationNumber")}
          />
          <Input
            label="Company phone (optional)"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            hint="With the country code, for example +914842001234."
            className="h-10"
            error={errors.contactPhone?.message}
            {...register("contactPhone")}
          />
        </div>
      </fieldset>
      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className="mb-2 text-body-sm font-medium">Administrator</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Administrator's name"
            autoComplete="off"
            className="h-10"
            error={errors.contactName?.message}
            {...register("contactName")}
          />
          <Input
            label="Administrator's email"
            type="email"
            inputMode="email"
            autoComplete="off"
            hint="The invitation goes here; it becomes their sign-in."
            className="h-10"
            error={errors.email?.message}
            {...register("email")}
          />
        </div>
      </fieldset>
      <p className="rounded-sm bg-info/12 px-3.5 py-2.5 text-body-sm">
        The operator still uploads its certificate, insurance and aircraft
        documents, and operations approve them before anything can be booked.
      </p>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary" className="h-10">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" className="h-10" loading={isSubmitting}>
          Add and send invitation
        </Button>
      </DialogFooter>
    </form>
  );
}
