import { type CSSProperties, type ForwardedRef, forwardRef, memo, useState } from "react";
import React, { useCallback, useEffect, useRef } from "react";
import classnames from "classnames";

import styles from "./TextBox.module.scss";

import type { RegisterComponentApiFn, UpdateStateFn } from "../../abstractions/RendererDefs";
import { useEvent } from "../../components-core/utils/misc";
import { defaultProps } from "./TextBox.defaults";
import { Adornment } from "../Input/InputAdornment";
import type { ValidationStatus } from "../abstractions";
import {
  PART_START_ADORNMENT,
  PART_INPUT,
  PART_END_ADORNMENT,
  PART_CONCISE_VALIDATION_FEEDBACK,
} from "../../components-core/parts";
import { Part } from "../Part/Part";
import { useFormContextPart } from "../Form/FormContext";
import { ConciseValidationFeedback } from "../ConciseValidationFeedback/ConciseValidationFeedback";
import { COMPONENT_PART_KEY } from "../../components-core/theming/responsive-layout";
import { useFormItemInputId } from "../FormItem/FormItemContext";

/**
 * TextBox component that supports text input with various configurations.
 * Features:
 * - Standard text, password, and search input types
 * - Input validation states
 * - Start/end adornments (icons and text)
 * - Password visibility toggle option
 */

type Props = {
  id?: string;
  type?: "text" | "password" | "search";
  value?: string;
  updateState?: UpdateStateFn;
  initialValue?: string;
  style?: CSSProperties;
  classes?: Record<string, string>;
  className?: string;
  maxLength?: number;
  enabled?: boolean;
  placeholder?: string;
  validationStatus?: ValidationStatus;
  onDidChange?: (newValue: string) => void;
  onFocus?: (event: React.FocusEvent<HTMLInputElement>) => void;
  onBlur?: (event: React.FocusEvent<HTMLInputElement>) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  registerComponentApi?: RegisterComponentApiFn;
  startText?: string;
  startIcon?: string;
  endText?: string;
  endIcon?: string;
  gap?: string;
  autoFocus?: boolean;
  autoComplete?: string | boolean;
  autoCorrect?: boolean;
  spellCheck?: boolean;
  autoCapitalize?: string;
  readOnly?: boolean;
  tabIndex?: number;
  required?: boolean;
  /**
   * When true and type is "password", displays a toggle icon to show/hide password text
   * Default: false
   */
  showPasswordToggle?: boolean;
  /**
   * The icon to show when the password is visible
   * Default: "eye"
   */
  passwordVisibleIcon?: string;
  /**
   * The icon to show when the password is hidden
   * Default: "eye-off"
   */
  passwordHiddenIcon?: string;
  verboseValidationFeedback?: boolean;
  validationIconSuccess?: string;
  validationIconError?: string;
  invalidMessages?: string[];
};

const normalizeOnOff = (value: boolean | undefined) =>
  value === undefined ? undefined : value ? "on" : "off";

const normalizeAutoComplete = (value: string | boolean | undefined) =>
  typeof value === "boolean" ? normalizeOnOff(value) : value;

export const TextBox = memo(
  forwardRef(function TextBox(
    {
      id: idProp,
      type = defaultProps.type,
      value = defaultProps.value,
      updateState = defaultProps.updateState,
      initialValue = defaultProps.initialValue,
      style,
      classes,
      className,
      maxLength,
      enabled = defaultProps.enabled,
      placeholder,
      validationStatus = defaultProps.validationStatus,
      invalidMessages = defaultProps.invalidMessages,
      onDidChange = defaultProps.onDidChange,
      onFocus = defaultProps.onFocus,
      onBlur = defaultProps.onBlur,
      onKeyDown = defaultProps.onKeyDown,
      registerComponentApi,
      startText,
      startIcon,
      endText,
      endIcon,
      gap,
      autoFocus,
      autoComplete = defaultProps.autoComplete,
      autoCorrect,
      spellCheck,
      autoCapitalize,
      readOnly,
      tabIndex,
      required,
      showPasswordToggle,
      passwordVisibleIcon = defaultProps.passwordVisibleIcon,
      passwordHiddenIcon = defaultProps.passwordHiddenIcon,
      verboseValidationFeedback,
      validationIconSuccess,
      validationIconError,
      ...rest
    }: Props,
    forwardedRef: ForwardedRef<HTMLDivElement>,
  ) {
    const id = useFormItemInputId(idProp);
    const inputRef = useRef<HTMLInputElement>(null);

    // State to control password visibility
    const [showPassword, setShowPassword] = useState(false);

    // Determine the actual input type based on the password visibility toggle
    const actualType = type === "password" && showPassword ? "text" : type;

    // Toggle password visibility
    const togglePasswordVisibility = useCallback(() => {
      setShowPassword((prev) => !prev);
    }, []);

    const contextVerboseValidationFeedback = useFormContextPart(
      (ctx) => ctx?.verboseValidationFeedback,
    );
    const contextValidationIconSuccess = useFormContextPart((ctx) => ctx?.validationIconSuccess);
    const contextValidationIconError = useFormContextPart((ctx) => ctx?.validationIconError);

    const finalVerboseValidationFeedback =
      verboseValidationFeedback ?? contextVerboseValidationFeedback ?? true;
    const finalValidationIconSuccess =
      validationIconSuccess ?? contextValidationIconSuccess ?? "checkmark";
    const finalValidationIconError = validationIconError ?? contextValidationIconError ?? "error";

    useEffect(() => {
      if (autoFocus) {
        setTimeout(() => {
          inputRef.current?.focus();
        }, 0);
      }
    }, [autoFocus, inputRef]);

    // --- NOTE: This is a workaround for the jumping caret issue.
    // --- Local state can sync up values that can get set asynchronously outside the component.
    const [localValue, setLocalValue] = React.useState(value);
    useEffect(() => {
      setLocalValue(value);
    }, [value]);
    // --- End NOTE

    // --- Initialize the related field with the input's initial value
    // Normalize null/undefined to empty string
    const normalizedInitialValue = initialValue ?? "";
    useEffect(() => {
      updateState({ value: normalizedInitialValue }, { initial: true });
    }, [normalizedInitialValue, updateState]);

    const updateValue = useCallback(
      (value: string) => {
        setLocalValue(value);
        updateState({ value });
        onDidChange(value);
      },
      [onDidChange, updateState],
    );

    // --- Handle the value change events for this input
    const onInputChange = useCallback(
      (event: React.ChangeEvent<HTMLInputElement>) => {
        updateValue(event.target.value);
      },
      [updateValue],
    );

    // --- Manage obtaining and losing the focus
    const handleOnFocus = useCallback(
      (event: React.FocusEvent<HTMLInputElement>) => {
        onFocus?.(event);
      },
      [onFocus],
    );

    const handleOnBlur = useCallback(
      (event: React.FocusEvent<HTMLInputElement>) => {
        onBlur?.(event);
      },
      [onBlur],
    );

    const focus = useCallback(() => {
      inputRef.current?.focus();
    }, []);

    // Relay focus from the outer div to the inner input without triggering browser scroll.
    // The outer div (tabIndex=-1) acts as a focus relay target; we don't want an additional
    // scroll side-effect here since the host already handles scroll if desired.
    // Only relay when focus arrives from outside — if a child (e.g. the password toggle button)
    // receives focus we must not steal it back, otherwise Tab navigation becomes trapped.
    const relayFocus = useCallback((e: React.FocusEvent<HTMLDivElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
        inputRef.current?.focus({ preventScroll: true });
      }
    }, []);

    const setValue = useEvent((newValue) => {
      updateValue(newValue);
    });

    useEffect(() => {
      registerComponentApi?.({
        focus,
        setValue,
      });
    }, [focus, registerComponentApi, setValue]);

    const searchAriaAttributes =
      type === "search"
        ? {
            "aria-controls": rest["aria-controls"],
            "aria-autocomplete": rest["aria-autocomplete"],
            "aria-activedescendant": rest["aria-activedescendant"],
          }
        : {};
    return (
      <div
        {...rest}
        ref={forwardedRef}
        className={classnames(classes?.[COMPONENT_PART_KEY], className, styles.inputRoot, {
          [styles.disabled]: !enabled,
          [styles.readOnly]: readOnly,
          [styles.error]: validationStatus === "error",
          [styles.warning]: validationStatus === "warning",
          [styles.valid]: validationStatus === "valid",
        })}
        tabIndex={-1}
        onFocus={relayFocus}
        style={{ ...style, gap }}
      >
        <Part partId={PART_START_ADORNMENT}>
          <Adornment
            text={startText}
            iconName={startIcon}
            className={classnames(styles.adornment)}
          />
        </Part>
        <Part partId={PART_INPUT}>
          <input
            id={id}
            ref={inputRef}
            type={actualType}
            aria-label={(rest as any)["aria-label"]}
            className={classnames(styles.input, {
              [styles.readOnly]: readOnly,
            })}
            disabled={!enabled}
            value={localValue}
            maxLength={maxLength}
            placeholder={placeholder}
            onChange={onInputChange}
            onFocus={handleOnFocus}
            onBlur={handleOnBlur}
            onKeyDown={onKeyDown}
            readOnly={readOnly}
            autoFocus={autoFocus}
            autoComplete={normalizeAutoComplete(autoComplete)}
            autoCorrect={normalizeOnOff(autoCorrect)}
            spellCheck={spellCheck}
            autoCapitalize={autoCapitalize}
            tabIndex={enabled ? tabIndex : -1}
            required={required}
            {...searchAriaAttributes}
          />
        </Part>
        {!readOnly && enabled && type == "search" && localValue?.length > 0 && (
          <Part partId={PART_END_ADORNMENT}>
            <Adornment
              iconName="close"
              className={styles.adornment}
              onClick={() => updateValue("")}
            />
          </Part>
        )}
        {!finalVerboseValidationFeedback && (
          <Part partId={PART_CONCISE_VALIDATION_FEEDBACK}>
            <ConciseValidationFeedback
              validationStatus={validationStatus}
              invalidMessages={invalidMessages}
              successIcon={finalValidationIconSuccess}
              errorIcon={finalValidationIconError}
            />
          </Part>
        )}
        {type === "password" && showPasswordToggle ? (
          <Part partId={PART_END_ADORNMENT}>
            <Adornment
              iconName={showPassword ? passwordVisibleIcon : passwordHiddenIcon}
              className={classnames(styles.adornment, styles.passwordToggle)}
              onClick={togglePasswordVisibility}
              tabIndex={-1}
            />
          </Part>
        ) : (
          <Part partId={PART_END_ADORNMENT}>
            <Adornment text={endText} iconName={endIcon} className={styles.adornment} />
          </Part>
        )}
      </div>
    );
  }),
);
