---
"xmlui": patch
---

Functions declared in `Main.xmlui.xs` are no longer exported as app globals. They used to travel with the `Globals.xs` functions into the global layer, so inside a user-defined component they were callable (the Scripting docs say they are not) and, below a container with a `var.`, they shadowed the component's own same-named functions. `Globals.xs` functions are unchanged; inline `<script>` functions in `Main.xmlui` were already local. A `Main.xmlui.xs` function that shares its name with a `Globals.xs` variable no longer replaces that variable.
