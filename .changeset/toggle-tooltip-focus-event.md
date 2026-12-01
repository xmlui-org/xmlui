---
"xmlui": patch
---

Input components (Checkbox, Switch, TextBox, TextArea, NumberBox, ColorPicker, FileInput, DatePicker) pass the focus/blur event to their `onFocus` / `onBlur` handlers instead of calling them with no arguments. An unlabeled control with a `tooltip` no longer throws `Cannot read properties of undefined (reading 'defaultPrevented')` on every focus and blur, and its tooltip opens on keyboard focus. The XMLUI `gotFocus` / `lostFocus` handlers now receive the `FocusEvent` as their first argument, as RadioGroup, Slider, TimeInput and DateInput already do.
