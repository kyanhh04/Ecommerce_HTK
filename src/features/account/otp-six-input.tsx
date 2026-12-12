/*
 * Copyright (c) 2026 MyCompany LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

"use client";

import React, { useRef } from "react";

interface OtpSixInputProps {
  value: string;
  onChange: (next: string) => void;
  onComplete: (code: string) => void;
  disabled?: boolean;
  ariaLabelPrefix: string;
}

export function OtpSixInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  ariaLabelPrefix,
}: OtpSixInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  const applyDigits = (nextDigits: string[], focusIndex?: number) => {
    const nextValue = nextDigits.join("").slice(0, 6);
    onChange(nextValue);
    if (typeof focusIndex === "number" && focusIndex >= 0 && focusIndex < 6) {
      inputsRef.current[focusIndex]?.focus();
    }
    if (nextValue.length === 6 && !disabled) {
      onComplete(nextValue);
    }
  };

  return (
    <div className="otp-six-group">
      {digits.map((digit, index) => (
        <input
          aria-label={`${ariaLabelPrefix} ${index + 1}`}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          autoFocus={index === 0}
          className="otp-six-input"
          disabled={disabled}
          inputMode="numeric"
          key={index}
          maxLength={6}
          onChange={(e) => {
            const cleaned = e.target.value.replace(/\D/g, "");
            if (!cleaned) {
              const next = [...digits];
              next[index] = "";
              applyDigits(next);
              return;
            }
            const next = [...digits];
            if (cleaned.length > 1) {
              for (
                let offset = 0;
                offset < cleaned.length && index + offset < 6;
                offset += 1
              ) {
                next[index + offset] = cleaned[offset];
              }
              const nextFocus = Math.min(index + cleaned.length, 5);
              applyDigits(next, nextFocus);
            } else {
              next[index] = cleaned;
              applyDigits(next, index < 5 ? index + 1 : index);
            }
          }}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              const next = [...digits];
              if (next[index]) {
                next[index] = "";
                applyDigits(next, index);
              } else if (index > 0) {
                next[index - 1] = "";
                applyDigits(next, index - 1);
              }
            } else if (e.key === "ArrowLeft" && index > 0) {
              e.preventDefault();
              inputsRef.current[index - 1]?.focus();
            } else if (e.key === "ArrowRight" && index < 5) {
              e.preventDefault();
              inputsRef.current[index + 1]?.focus();
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = e.clipboardData
              .getData("text")
              .replace(/\D/g, "")
              .slice(0, 6);
            if (!pasted) return;
            const next = Array.from({ length: 6 }, (_, i) => pasted[i] ?? "");
            applyDigits(next, Math.min(pasted.length, 5));
          }}
          ref={(el) => {
            inputsRef.current[index] = el;
          }}
          type="text"
          value={digit}
        />
      ))}
    </div>
  );
}
