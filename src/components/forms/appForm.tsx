"use client";

import React, { useId } from "react";
import { createFormHook, createFormHookContexts, useSelector } from "@tanstack/react-form";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts();

/** Standard Schema validators report issue objects, plain validators report strings. */
function errorMessages(errors: unknown[]): string[] {
  const messages = errors
    .map((error) => {
      if (typeof error === "string") return error;
      if (error && typeof error === "object" && "message" in error) return String(error.message);
      return null;
    })
    .filter((message): message is string => Boolean(message));
  return [...new Set(messages)];
}

/** Errors wait until the field is left or a submit is attempted, so typing the first character is not scolded. */
function useVisibleErrors() {
  const field = useFieldContext<unknown>();
  // Field components only get the field context; the form context exists inside form.AppForm alone.
  const form = field.form;
  const isBlurred = useSelector(field.store, (state) => state.meta.isBlurred);
  const errors = useSelector(field.store, (state) => state.meta.errors);
  const submitted = useSelector(form.store, (state) => state.submissionAttempts > 0);
  return isBlurred || submitted ? errorMessages(errors) : [];
}

const controlClass =
  "w-full min-h-[44px] rounded-lg border bg-[#f8fafc] px-3.5 py-2 text-sm text-[#0f172a] placeholder:text-[#64748b] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a2b9] focus-visible:border-[#00a2b9] disabled:cursor-not-allowed disabled:opacity-60";

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string;
  errors: string[];
  children: (describedBy: string | undefined) => React.ReactNode;
}

function FieldShell({ id, label, hint, errors, children }: FieldShellProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = errors.length > 0 ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-[#334155]">
        {label}
      </label>
      {children(describedBy)}
      {errors.length > 0 ? (
        <p id={errorId} className="text-xs text-[#b91c1c]">
          {errors.join(". ")}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-[#64748b]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  hint?: string;
  placeholder?: string;
  /** Unit codes and names are stored upper case, so the field shows exactly what will be saved. */
  uppercase?: boolean;
  autoFocus?: boolean;
  className?: string;
}

function TextField({ label, hint, placeholder, uppercase, autoFocus, className }: TextFieldProps) {
  const field = useFieldContext<string>();
  const value = useSelector(field.store, (state) => state.value);
  const errors = useVisibleErrors();
  const id = useId();

  return (
    <FieldShell id={id} label={label} hint={hint} errors={errors}>
      {(describedBy) => (
        <input
          id={id}
          name={field.name}
          value={value}
          placeholder={placeholder}
          data-autofocus={autoFocus || undefined}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={errors.length > 0}
          aria-describedby={describedBy}
          onBlur={field.handleBlur}
          onChange={(e) => field.handleChange(uppercase ? e.target.value.toUpperCase() : e.target.value)}
          className={cn(
            controlClass,
            errors.length > 0 ? "border-[#dc2626]" : "border-[#cbd5e1]",
            className
          )}
        />
      )}
    </FieldShell>
  );
}

interface SelectFieldProps {
  label: string;
  hint?: string;
  placeholder: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  disabled?: boolean;
}

function SelectField({ label, hint, placeholder, options, disabled }: SelectFieldProps) {
  const field = useFieldContext<string>();
  const value = useSelector(field.store, (state) => state.value);
  const errors = useVisibleErrors();
  const id = useId();

  return (
    <FieldShell id={id} label={label} hint={hint} errors={errors}>
      {(describedBy) => (
        <select
          id={id}
          name={field.name}
          value={value}
          disabled={disabled}
          aria-invalid={errors.length > 0}
          aria-describedby={describedBy}
          onBlur={field.handleBlur}
          onChange={(e) => field.handleChange(e.target.value)}
          className={cn(controlClass, "cursor-pointer", errors.length > 0 ? "border-[#dc2626]" : "border-[#cbd5e1]")}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const form = useFormContext();
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);

  // Stays enabled while the form is invalid: a click shows every error at once instead of a dead button.
  return (
    <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
      {isSubmitting ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          {pendingLabel}
        </>
      ) : (
        label
      )}
    </Button>
  );
}

/** The form-level error from onSubmitAsync, i.e. what the server refused. */
function SubmitError() {
  const form = useFormContext();
  const error = useSelector(form.store, (state) => state.errorMap.onSubmit);
  const message = typeof error === "string" ? error : null;
  if (!message) return null;

  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl bg-[#fef2f2] p-3 text-sm text-[#b91c1c]">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ef4444]" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, SelectField },
  formComponents: { SubmitButton, SubmitError },
});
