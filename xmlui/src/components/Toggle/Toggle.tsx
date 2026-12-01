import { type ReactNode } from "react";
import { memo, useMemo } from "react";
import React, {
  type ForwardedRef,
  forwardRef,
  useCallback,
  useEffect,
  useState,
} from "react";
import classnames from "classnames";

import styles from "./Toggle.module.scss";

import type { RegisterComponentApiFn, UpdateStateFn } from "../../abstractions/RendererDefs";
import { noop } from "../../components-core/constants";
import { useEvent } from "../../components-core/utils/misc";
import type { ValidationStatus } from "../abstractions";
import { defaultProps } from "./Toggle.defaults";
import { PART_INPUT } from "../../components-core/parts";
import { useComposedRefs } from "@radix-ui/react-compose-refs";
import { Part } from "../Part/Part";
import { COMPONENT_PART_KEY } from "../../components-core/theming/responsive-layout";
import { useFormItemInputId } from "../FormItem/FormItemContext";

type ToggleProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "readOnly" | "onClick" | "onFocus" | "onBlur"
> & {
  initialValue?: boolean;
  value?: boolean;
  enabled?: boolean;
  readOnly?: boolean;
  validationStatus?: ValidationStatus;
  updateState?: UpdateStateFn;
  onClick?: (event: React.MouseEvent) => void;
  onDidChange?: (newValue: boolean) => void;
  onFocus?: (event: React.FocusEvent<HTMLInputElement>) => void;
  onBlur?: (event: React.FocusEvent<HTMLInputElement>) => void;
  variant?: "checkbox" | "switch";
  indeterminate?: boolean;
  classes?: Record<string, string>;
  registerComponentApi?: RegisterComponentApiFn;
  inputRenderer?: (contextVars: any, input?: ReactNode) => ReactNode;
  "aria-label"?: string;
  invalidMessages?: string[];
  validationResult?: ReactNode;
  validationInProgress?: boolean;
};

function transformToLegitValue(inp: unknown): boolean {
  if (typeof inp === "undefined" || inp === null) {
    return false;
  }
  if (typeof inp === "boolean") {
    return inp;
  }
  if (typeof inp === "number") {
    return !isNaN(inp) && !!inp;
  }
  if (typeof inp === "string") {
    return inp.trim() !== "" && inp.toLowerCase() !== "false";
  }
  if (Array.isArray(inp)) {
    return inp.length > 0;
  }
  if (typeof inp === "object") {
    return Object.keys(inp).length > 0;
  }
  return false;
}

export const Toggle = memo(forwardRef(function Toggle(
  {
    id: idProp,
    initialValue = defaultProps.initialValue,
    value = defaultProps.value,
    enabled = defaultProps.enabled,
    style,
    readOnly,
    validationStatus = defaultProps.validationStatus,
    updateState = noop,
    onClick = noop,
    onDidChange = noop,
    onFocus = noop,
    onBlur = noop,
    variant = "checkbox",
    indeterminate = defaultProps.indeterminate,
    classes,
    className,
    required,
    autoFocus,
    registerComponentApi,
    inputRenderer,
    tabIndex,
    "aria-label": ariaLabel,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    invalidMessages: _invalidMessages,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    validationResult: _validationResult,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    validationInProgress: _validationInProgress,
    ...rest
  }: ToggleProps,
  forwardedRef: ForwardedRef<HTMLInputElement>,
) {
  const id = useFormItemInputId(idProp);
  const innerRef = React.useRef<HTMLInputElement | null>(null);
  const composedRef = useComposedRefs(forwardedRef, innerRef);

  const initialCycleRef = React.useRef(true);
  const [suppressTransition, setSuppressTransition] = useState(() => transformToLegitValue(initialValue));

  useEffect(() => {
    const legitInitial = transformToLegitValue(initialValue);
    updateState({ value: legitInitial }, { initial: true });
    if (initialCycleRef.current) {
      initialCycleRef.current = false;
      if (legitInitial) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setSuppressTransition(false);
          });
        });
      }
    }
  }, [initialValue, updateState]);

  const updateValue = useCallback(
    (value: boolean) => {
      if (innerRef.current?.checked === value) return;
      updateState({ value });
      onDidChange(value);
    },
    [onDidChange, updateState],
  );

  const onInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      if (readOnly) {
        return;
      }
      updateState({ value: event.target.checked });
      onDidChange(event.target.checked);
    },
    [onDidChange, readOnly, updateState],
  );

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

  const handleOnClick = useCallback(
    (event: React.MouseEvent<HTMLInputElement>) => {
      onClick(event);
      event.stopPropagation();
    },
    [onClick],
  );

  useEffect(() => {
    if (typeof indeterminate === "boolean" && innerRef.current) {
      innerRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  const focus = useCallback(() => {
    innerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (innerRef.current && autoFocus) {
      setTimeout(() => focus(), 0);
    }
  }, [focus, autoFocus]);

  const setValue = useEvent((newValue) => {
    updateValue(transformToLegitValue(newValue));
  });

  useEffect(() => {
    registerComponentApi?.({
      focus,
      setValue,
    });
  }, [focus, registerComponentApi, setValue]);

  const input = useMemo(() => {
    const legitValue = transformToLegitValue(value);
    return (
      <Part partId={PART_INPUT}>
        <input
          {...rest}
          data-component-type="Toggle"
          id={id}
          ref={composedRef}
          type="checkbox"
          role={variant}
          checked={legitValue}
          disabled={!enabled}
          tabIndex={tabIndex}
          aria-label={ariaLabel}
          required={required}
          readOnly={readOnly}
          aria-readonly={readOnly}
          aria-checked={indeterminate ? "mixed" : legitValue}
          aria-required={required}
          aria-disabled={!enabled}
          onClick={handleOnClick}
          onChange={onInputChange}
          onFocus={handleOnFocus}
          onBlur={handleOnBlur}
          autoFocus={autoFocus}
          style={style}
          className={classnames(
            !inputRenderer ? classes?.[COMPONENT_PART_KEY] : undefined,
            className,
            styles.resetAppearance,
            {
              [styles.checkbox]: variant === "checkbox",
              [styles.switch]: variant === "switch",
              [styles.error]: validationStatus === "error",
              [styles.warning]: validationStatus === "warning",
              [styles.valid]: validationStatus === "valid",
              [styles.noTransition]: suppressTransition,
            },
          )}
        />
      </Part>
    );
  }, [
    rest,
    classes,
    className,
    inputRenderer,
    composedRef,
    style,
    id,
    enabled,
    tabIndex,
    ariaLabel,
    handleOnBlur,
    handleOnFocus,
    handleOnClick,
    onInputChange,
    readOnly,
    required,
    validationStatus,
    value,
    variant,
    indeterminate,
    autoFocus,
    suppressTransition,
  ]);

  return inputRenderer ? (
    <label className={classnames(styles.label, classes?.[COMPONENT_PART_KEY])}>
      <div className={styles.inputContainer}>{input}</div>
      {inputRenderer({
        $checked: transformToLegitValue(value),
        $setChecked: setValue,
      })}
    </label>
  ) : (
    input
  );
}));
