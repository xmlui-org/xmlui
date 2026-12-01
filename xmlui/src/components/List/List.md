%-DESC-START

**Key features:**

- **Virtualization**: Renders only visible items for optimal performance with large datasets
- **Advanced grouping**: Group data by any field with customizable headers and footers
- **Built-in sorting**: Sort by any data field in ascending or descending order
- **Visual formatting**: Pre-styled list appearance with borders, spacing, and layout
- **Pagination support**: Handle large datasets with built-in pagination controls
- **Empty state handling**: Customizable templates for when no data is available

**List vs Items:**
Use `List` for complex data presentation requiring performance optimization, grouping, sorting, or visual formatting. Use `Items` for simple data iteration without layout requirements.

`List` keeps a bounded cache of recently rendered virtualized rows by default. This reduces remount and measurement flash when users scroll back through content they have already seen. Set `renderCache="{false}"` to minimize mounted DOM nodes, tune `renderCacheSize` for the number of recently rendered rows to retain, and use `virtualBufferSize` when fast scrolling should prepare more never-seen rows just outside the viewport.

In the following examples all use the same list of data which looks like so:

| Id  | Name    | Quantity | Unit   | Category   | Key |
| :-- | :------ | :------- | :----- | :--------- | :-- |
| 0   | Apples  | 5        | pieces | fruits     | 5   |
| 1   | Bananas | 6        | pieces | fruits     | 4   |
| 2   | Carrots | 100      | grams  | vegetables | 3   |
| 3   | Spinach | 1        | bunch  | vegetables | 2   |
| 4   | Milk    | 10       | liter  | diary      | 1   |
| 5   | Cheese  | 200      | grams  | diary      | 0   |

The data is provided as JSON.

%-DESC-END

%-PROP-START data

Note how the `List` infers the given data and provides a simple layout for it.
To tweak what data and how it is displayed, see the [`itemTemplate` section](#itemtemplate).

```xmlui copy
<App>
  <List data='{[...]}' />
</App>
```

```xmlui-pg name="Example: data" height="400px"
<App>
  <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}' />
</App>
```

You can also provide the `List` with data directly from an API via this property.

In the example below, the `List` also uses the `itemTemplate` property to access the data attributes as well.
See the [itemTemplate section](#itemtemplate).

```xmlui-pg copy name="Example: data API Call" height="400px"
<App>
  <List data='https://api.spacexdata.com/v3/rockets'>
    <property name="itemTemplate">
      <Card>
        <Image height="100px" fit="cover" src="{$item.flickr_images[0]}"/>
        <Text value="{$item.country}" />
        <Text value="{$item.company}" variant="strong" />
      </Card>
    </property>
  </List>
</App>
```

%-PROP-END

%-PROP-START dataRefreshMode

Use `dataRefreshMode="preserve-state"` when a List receives refreshed `data` after backend mutations. The list keeps the current scroll position, group expansion state, and row selection for source rows whose `idKey` values still exist.

For a complete backend-style insert, update, and delete workflow, see [Preserve collection state across data refreshes](/docs/howto/preserve-tree-state-across-data-refreshes).

For mutation flows where only the next refresh should preserve state, call `preserveStateOnNextDataRefresh()` before updating or refetching the data:

```xmlui-pg name="Example: Preserve List state for the next refresh" height="260px" /preserveStateOnNextDataRefresh/
<App var.items="{Array.from({ length: 20 }, (_, i) => ({ id: 'row-' + (i + 1), name: 'Row ' + (i + 1) }))}">
  <Button onClick="
    list.preserveStateOnNextDataRefresh({ operation: 'insert' });
    items = [...items, { id: 'row-new', name: 'Inserted row' }];
  ">
    Add row
  </Button>
  <List id="list" height="180px" dataRefreshMode="reset" data="{items}">
    <Text value="{$item.name}" />
  </List>
</App>
```

Stable, unique `idKey` values are required. If an inserted row is outside the viewport and the refresh options use `operation: "insert"` or `scrollTarget: "first-inserted"`, the list scrolls the first inserted visible row into view after reconciliation.

%-PROP-END

%-PROP-START defaultGroups

> [!INFO]
> For the `defaultGroups` property to work, the data must be sectioned using the [`groupBy`](#groupBy) property, and either a [`groupHeaderTemplate`](#groupHeaderTemplate) or a [`groupFooterTemplate`](#groupFooterTemplate) needs to be provided.

```xmlui copy {4}
<App>
  <List
    data='{[...]}'
    defaultGroups="{['dairy', 'meat', 'vegetables']}"
    groupBy="category" >
    <property name="groupHeaderTemplate">
      <VStack>
        <Text variant="subtitle" value="{$group.key}" />
      </VStack>
    </property>
  </List>
</App>
```

```xmlui-pg name="Example: defaultGroups" height="400px"
<App>
  <List
    data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
    defaultGroups="{['dairy', 'meat', 'vegetables']}"
    groupBy="category">
    <property name="groupHeaderTemplate">
      <VStack>
        <Text variant="subtitle" value="{$group.key}" />
      </VStack>
    </property>
  </List>
</App>
```

%-PROP-END

%-PROP-START emptyListTemplate

```xmlui-pg copy display name="Example: emptyListTemplate" height="140px"
<App>
  <List>
    <property name="emptyListTemplate">
      <VStack horizontalAlignment="center">
        <Text variant="strong" value="Empty..." />
      </VStack>
    </property>
  </List>
</App>
```

%-PROP-END

%-PROP-START idKey

```xmlui /idKey="key"/
<App>
  <List idKey="key" data='{[...]}' />
</App>
```

> [!WARNING] The named attribute is the row's **identity**, not a display hint. Its values must be unique across the data and never empty. Duplicate or empty values make virtualized rows reconcile incorrectly — rows can paint on top of one another once the row set changes size — and cause selection state to be shared between rows. Neither failure raises an error; in a development build `List` warns on the console when it sees them.
>
> When rows come from several sources that each carry their own ids, those ids are usually not unique together. Synthesize a key that is unique across the combined set and point `idKey` at that instead.

```xmlui-pg name="Example: idKey" height="400px"
<App>
  <List idKey="key" data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}' />
</App>
```

%-PROP-END

%-PROP-START itemTemplate

Note how in the example below the `$item` is used to access the `name`, `quantity` and `unit` attributes.

```xmlui copy {3-14}
<App>
  <List data='{[...]}'>
    <property name="itemTemplate">
      <Card>
        <HStack verticalAlignment="center">
          <Icon name="info" />
          <Text value="{$item.name}" variant="strong" />
        </HStack>
        <HStack>
          <Text value="{$item.quantity}" />
          <Text value="{$item.unit}" variant="em" />
        </HStack>
      </Card>
    </property>
  </List>
</App>
```

```xmlui-pg name="Example: itemTemplate" height="400px"
<App>
  <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'>
    <property name="itemTemplate">
      <Card>
        <HStack verticalAlignment="center">
          <Icon name="info" />
          <Text value="{$item.name}" variant="strong" />
        </HStack>
        <HStack>
          <Text value="{$item.quantity}" />
          <Text value="{$item.unit}" variant="em" />
        </HStack>
      </Card>
    </property>
  </List>
</App>
```

%-PROP-END

%-PROP-START limit

```xmlui /limit="4"/
<App>
  <List limit="3" data='{[...]}' />
</App>
```

```xmlui-pg name="Example: limit" height="400px"
<App>
  <List limit="3" data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}' />
</App>
```

%-PROP-END

%-PROP-START loading

This boolean property indicates whether the list is currently loading data. While loading is `true`
and no list items are available, the list shows its loading UI after the configured
[`loadingDelay`](#loadingdelay).

```xmlui-pg copy display name="Example: loading" height="120px"
<App>
  <List loading="true" loadingDelay="0" />
</App>
```

%-PROP-END

%-PROP-START loadingDelay

The `loadingDelay` property controls how many milliseconds the list waits before showing its loading
UI. The default is `400`, which prevents flicker when data loads quickly. Set it to `0` to show the
loading UI immediately.

```xmlui-pg copy display name="Example: loading delay" height="180px" /loadingDelay/
<App var.isLoading="{false}" var.items="{[]}">
  <Button
    label="Load"
    onClick="isLoading = true; delay(1000); items = [{ id: 1, name: 'Loaded item' }]; isLoading = false" />
  <List loading="{isLoading}" loadingDelay="400" data="{items}">
    <Text>{$item.name}</Text>
  </List>
</App>
```

%-PROP-END

%-PROP-START orderBy

```xmlui /orderBy="{{ field: 'quantity', direction: 'desc' }}"/
<App>
  <List orderBy="{{ field: 'quantity', direction: 'desc' }}" data='{[...]}' />
</App>
```

```xmlui-pg name="Example: orderBy" height="400px"
<App>
  <List
    orderBy="{{ field: 'quantity', direction: 'desc' }}"
    data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}' />
</App>
```

%-PROP-END

%-PROP-START pageInfo

It contains the following boolean attributes:

| Attribute            | Description                        |
| :------------------- | :--------------------------------- |
| `hasPrevPage`        | Does the list have a previous page |
| `hasNextPage`        | Does the list have a next page     |
| `isFetchingPrevPage` | _TBD_                              |
| `isFetchingNextPage` | _TBD_                              |

%-PROP-END

%-PROP-START groupBy

> [!INFO]
> For the `groupBy` property to work, either a [`groupHeaderTemplate`](#groupHeaderTemplate)
> or a [`groupFooterTemplate`](#groupFooterTemplate) needs to be provided.

`groupBy` accepts either a **string** (the name of the item field to group by) or a **function** that receives each list item and returns the grouping key.

**String usage** — group by a field name directly:

```xmlui copy {3}
<App>
  <List
    data='{[...]}'
    groupBy="category">
    <property name="groupHeaderTemplate">
      <VStack>
        <Text variant="subtitle" value="{$group.key}" />
      </VStack>
    </property>
  </List>
</App>
```

**Function usage** — compute the grouping key from each item:

```xmlui copy {3}
<App>
  <List
    data='{[...]}'
    groupBy="{(item) => item.name[0]}">
    <property name="groupHeaderTemplate">
      <VStack>
        <Text variant="subtitle" value="{$group.key}" />
      </VStack>
    </property>
  </List>
</App>
```

```xmlui-pg name="Example: groupBy" height="400px"
<App>
  <List
    data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
    groupBy="category">
    <property name="groupHeaderTemplate">
      <VStack>
        <Text variant="subtitle" value="{$group.key}" />
      </VStack>
    </property>
  </List>
</App>
```

```xmlui-pg name="Example: groupBy (function)" height="400px"
<App>
  <List
    data='{[
  { id: 0, name: "Apples" },
  { id: 1, name: "Avocado" },
  { id: 2, name: "Bananas" },
  { id: 3, name: "Carrots" },
  { id: 4, name: "Cheese" },
  { id: 5, name: "Cherries" },
  { id: 6, name: "Milk" },
]}'
    groupBy="{(item) => item.name[0]}">
    <property name="groupHeaderTemplate">
      <VStack>
        <Text variant="subtitle" value="{$group.key}" />
      </VStack>
    </property>
    <Text value="{$item.name}" />
  </List>
</App>
```

%-PROP-END

%-PROP-START groupFooterTemplate

The structure of `$group` in a `groupFooterTemplate` is the following:

| Attribute | Description                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| id        | Unique identifier for the section. It is commonly generated from the attribute name provided via `groupBy`. |
| items     | The items filtered from the original data list that fall into this section.                                 |
| key       | The attribute name to section by provided via `groupBy`                                                     |

This example displays a separator line in the groups' footer:

```xmlui copy {8-12}
<App>
  <List data='{[...]}' groupBy="category">
    <property name="groupHeaderTemplate">
      <VStack>
        <Text variant="subtitle" value="{$group.key}" />
      </VStack>
    </property>
    <property name="groupFooterTemplate">
      <VStack paddingVertical="$space-normal">
        <ContentSeparator/>
      </VStack>
    </property>
  </List>
</App>
```

```xmlui-pg name="Example: groupFooterTemplate" height="400px"
<App>
  <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
groupBy="category">
    <property name="groupHeaderTemplate">
      <VStack>
        <Text variant="subtitle" value="{$group.key}" />
      </VStack>
    </property>
    <property name="groupFooterTemplate">
      <VStack paddingVertical="$space-normal">
        <ContentSeparator/>
      </VStack>
    </property>
  </List>
</App>
```

%-PROP-END

%-PROP-START groupHeaderTemplate

The structure of `$group` in a `groupHeaderTemplate` is the following:

| Attribute | Description                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| id        | Unique identifier for the section. It is commonly generated from the attribute name provided via `groupBy`. |
| items     | The items filtered from the original data list that fall into this section.                                 |
| key       | The attribute name to section by provided via `groupBy`                                                     |

```xmlui copy {3-7}
<App>
  <List data='{[...]}' groupBy="category">
    <property name="groupHeaderTemplate">
      <Stack padding="$space-2">
        <Text variant="subtitle" value="{$group.key}" />
      </Stack>
    </property>
  </List>
</App>
```

```xmlui-pg copy name="Example: groupHeaderTemplate" height="400px"
<App>
  <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
  groupBy="category">
    <property name="groupHeaderTemplate">
      <Stack padding="$space-2">
        <Text variant="subtitle" value="{$group.key}" />
      </Stack>
    </property>
  </List>
</App>
```

%-PROP-END

%-PROP-START selectedIndex

```xmlui /selectedIndex="5"/
<App>
  <List selectedIndex="5" data='{[...]}' />
</App>
```

```xmlui-pg name="Example: selectedIndex" height="400px"
<App>
  <List selectedIndex="5" data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}' />
</App>
```

%-PROP-END

%-PROP-START scrollAnchor

```xmlui /scrollAnchor="bottom"/
<App>
  <List scrollAnchor="bottom" data='{[...]}' height="300px" />
</App>
```

```xmlui-pg name="Example: scrollAnchor" height="380px"
<App>
  <List scrollAnchor="bottom" height="300px" data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}' />
</App>
```

%-PROP-END

%-PROP-START availableGroups

```xmlui {5}
<App>
  <List
    data="{[...]}"
    groupBy="category"
    availableGroups="{['fruits', 'vegetables']}">
    <property name="groupHeaderTemplate">
      <Stack>
        <Text variant="subtitle" value="{$group.key}" />
      </Stack>
    </property>
  </List>
</App>
```

```xmlui-pg name="Example: availableGroups" height="400px"
<App>
  <List availableGroups="{['fruits', 'vegetables']}" groupBy="category"
  data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'>
    <property name="groupHeaderTemplate">
      <Stack>
        <Text variant="subtitle" value="{$group.key}" />
      </Stack>
    </property>
  </List>
</App>
```

%-PROP-END

%-PROP-START borderCollapse

Note how the `List` on the right has different borders:

```xmlui /borderCollapse/
<App>
  <HStack>
    <List
      data="{[...]}"
      groupBy="category"
      borderCollapse="false"
      width="$space-64"
    >
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
    <List
      data="{[...]}"
      groupBy="category"
      borderCollapse="true"
      width="$space-64"
    >
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
  </HStack>
</App>
```

```xmlui-pg name="Example: borderCollapse" height="400px"
<App>
  <HStack>
    <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
  groupBy="category" borderCollapse="false" width="$space-64">
    <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
    <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
      groupBy="category" borderCollapse="true" width="$space-64">
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
  </HStack>
</App>
```

%-PROP-END

%-PROP-START groupsInitiallyExpanded

Note how the groups in the right `List` are expanded by default:

```xmlui /groupsInitiallyExpanded/
<App>
  <HStack gap="$space-2">
    <List data="{[...]}"
      groupBy="category"
      groupsInitiallyExpanded="false"
      width="$space-48">
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
    <List data="{[...]}"
      groupBy="category"
      groupsInitiallyExpanded="true"
      width="$space-48">
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
  </HStack>
</App>
```

```xmlui-pg name="Example: groupsInitiallyExpanded" height="400px"
<App>
  <HStack gap="$space-2">
    <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
  groupBy="category" groupsInitiallyExpanded="false" width="$space-48">
    <property name="groupHeaderTemplate">
      <Stack>
        <Text variant="subtitle" value="{$group.key}" />
      </Stack>
    </property>
  </List>
  <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
      groupBy="category" groupsInitiallyExpanded="true" width="$space-48">
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
  </HStack>
</App>
```

%-PROP-END

%-PROP-START hideEmptyGroups

Note how the `meats` category is not displayed in the right `List`:

```xmlui {7, 19}
<App>
  <HStack gap="$space-2">
    <List
      data="{[...]}"
      defaultGroups="{['meats']}"
      groupBy="category"
      hideEmptyGroups="false"
      width="$space-48">
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
    <List
      data="{[...]}"
      defaultGroups="{['meats']}"
      groupBy="category"
      hideEmptyGroups="true"
      width="$space-48">
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
  </HStack>
</App>
```

```xmlui-pg name="Example: hideEmptyGroups" height="400px"
<App>
  <HStack gap="$space-2">
    <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
  defaultGroups="{['meats']}" groupBy="category" hideEmptyGroups="false" width="$space-48">
    <property name="groupHeaderTemplate">
      <Stack>
        <Text variant="subtitle" value="{$group.key}" />
      </Stack>
    </property>
  </List>
  <List data='{[
  {
    id: 0,
    name: "Apples",
    quantity: 5,
    unit: "pieces",
    category: "fruits",
    key: 5,
  },
  {
    id: 1,
    name: "Bananas",
    quantity: 6,
    unit: "pieces",
    category: "fruits",
    key: 4,
  },
  {
    id: 2,
    name: "Carrots",
    quantity: 100,
    unit: "grams",
    category: "vegetables",
    key: 3,
  },
  {
    id: 3,
    name: "Spinach",
    quantity: 1,
    unit: "bunch",
    category: "vegetables",
    key: 2,
  },
  {
    id: 4,
    name: "Milk",
    quantity: 10,
    unit: "liter",
    category: "dairy",
    key: 1,
  },
  {
    id: 5,
    name: "Cheese",
    quantity: 200,
    unit: "grams",
    category: "dairy",
    key: 0,
  },
]}'
      defaultGroups="{['meats']}" groupBy="category" hideEmptyGroups="true" width="$space-48">
      <property name="groupHeaderTemplate">
        <Stack>
          <Text variant="subtitle" value="{$group.key}" />
        </Stack>
      </property>
    </List>
  </HStack>
</App>
```

%-PROP-END

%-PROP-START enableMultiRowSelection

```xmlui copy /enableMultiRowSelection="false"/
<App>
  <List data='{[...]}' rowsSelectable="true" enableMultiRowSelection="false">
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: enableMultiRowSelection"
<App>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}' rowsSelectable="true" enableMultiRowSelection="false">
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-PROP-END

%-PROP-START hideSelectionCheckboxes

The default value is `false`. When set to `true`, the selection checkboxes are hidden while
selection via click, keyboard, and the programmatic API still work as expected.

```xmlui copy /hideSelectionCheckboxes="true"/
<App>
  <List
    data='{[...]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    hideSelectionCheckboxes="true"
  >
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: hideSelectionCheckboxes"
<App>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}' rowsSelectable="true" enableMultiRowSelection="true" hideSelectionCheckboxes="true">
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-PROP-END

%-PROP-START selectionCheckboxPosition

When `"overlay"` is active, use
[`selectionCheckboxAnchor`](#selectionCheckboxAnchor),
[`selectionCheckboxOffsetX`](#selectionCheckboxOffsetX), and
[`selectionCheckboxOffsetY`](#selectionCheckboxOffsetY) to fine-tune the position.

```xmlui copy /selectionCheckboxPosition="overlay"/
<App>
  <List data='{[...]}' rowsSelectable="true" selectionCheckboxPosition="overlay">
    <Card paddingLeft="40px">{$item.name}</Card>
  </List>
</App>
```

```xmlui-pg name="Example: selectionCheckboxPosition overlay"
<App>
  <List
    enableMultiRowSelection="true"
    data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
    rowsSelectable="true"
    selectionCheckboxPosition="overlay"
  >
    <Card paddingLeft="40px">
      {$item.name} — {$item.category}
    </Card>
  </List>
</App>
```

%-PROP-END

%-PROP-START selectionCheckboxAnchor

Use `"center-left"` or `"center-right"` to vertically center the checkbox regardless of
row height — ideal for card-style layouts.

```xmlui copy /selectionCheckboxAnchor="bottom-left"/
<App>
  <List data='{[...]}'
    rowsSelectable="true"
    selectionCheckboxPosition="overlay"
    selectionCheckboxAnchor="bottom-left">
    <Card paddingLeft="40px">{$item.name}</Card>
  </List>
</App>
```

```xmlui-pg name="Example: selectionCheckboxAnchor"
<App>
    <List
      enableMultiRowSelection="true"
      data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
      rowsSelectable="true"
      selectionCheckboxPosition="overlay"
      selectionCheckboxAnchor="bottom-left"
    >
      <Card paddingLeft="36px" minHeight="50px">
        {$item.name}
      </Card>
    </List>
</App>
```

%-PROP-END

%-PROP-START selectionCheckboxSize

Sets the width and height of the checkbox element. Accepts any CSS length value such as
`"16px"` or `"20px"`. When not set the browser default size is used. Applies in both
`"before"` and `"overlay"` modes.

```xmlui copy /selectionCheckboxSize="20px"/
<App>
  <List data='{[...]}' rowsSelectable="true" selectionCheckboxSize="20px">
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: selectionCheckboxSize"
<App>
  <List
    enableMultiRowSelection="true"
    data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
    rowsSelectable="true"
    selectionCheckboxSize="20px"
  >
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-PROP-END

%-PROP-START initiallySelected

The following example pre-selects the first and third items (IDs `0` and `2`) when the list renders:

```xmlui copy /initiallySelected="{[0, 2]}"/
<App>
  <List data='{[...]}' rowsSelectable="true" initiallySelected="{[0, 2]}">
    <Text>{$isSelected ? '✓ ' : ''}{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: initiallySelected"
<App>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}' rowsSelectable="true" initiallySelected="{[0, 2]}">
    <Text>{$isSelected ? "✓ " : ""}{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-PROP-END

%-PROP-START keyBindings

This property uses the following default key bindings:

```json
{
  "selectAll": "CmdOrCtrl+A",
  "cut": "CmdOrCtrl+X",
  "copy": "CmdOrCtrl+C",
  "paste": "CmdOrCtrl+V",
  "delete": "Delete"
}
```

You can use these accelerator key names:

- `CmdOrCtrl`: Command on macOS, Ctrl on Windows/Linux
- `Alt`: Alt/Option
- `Shift`: Shift
- `Super`: Command on macOS, Windows key on Windows/Linux
- `Ctrl`: Control key
- `Cmd`: Command key (macOS only)

%-PROP-END

%-PROP-START rowsSelectable

The default value is `false`. When enabled, clicking a row selects it and highlights it.
The current selection state is exposed to the item template via the `$isSelected` context variable.

```xmlui copy /rowsSelectable="true"/ /$isSelected/
<App>
  <List data='{[...]}' rowsSelectable="true">
    <Text color="{$isSelected ? '$color-primary' : 'inherit'}">{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: rowsSelectable"
<App>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}' rowsSelectable="true">
    <Text color="{$isSelected ? '$color-primary' : 'inherit'}">{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-PROP-END

%-PROP-START rowUnselectablePredicate

Rows matching this predicate cannot be selected and are excluded from select-all operations.
The selection checkbox is automatically displayed as disabled for these rows, providing visual feedback to users.

```xmlui copy {4}
<App>
  <List data='{[...]}'
    rowsSelectable="true"
    rowUnselectablePredicate="{(item) => item.category === 'vegetables'}">
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: rowUnselectablePredicate"
<App>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    rowUnselectablePredicate="{(item) => item.category === 'vegetables'}">
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-PROP-END

%-PROP-START syncWithVar

The following example demonstrates two independent `MyList` components sharing selection state
through a global variable. Selecting a row in either list immediately reflects in the other:

> [!INFO]
> `syncWithVar` works with both global and local variables. When using local variables, ensure all Lists in the sync have that variable in their scope.

```xmlui-pg name="List"
---app copy display /global.selState/ filename="Main.xmlui"
<App global.selState="{{}}">
  <MyList />
  <Text>Selection: {JSON.stringify(selState)}</Text>
  <MyList />
</App>
---comp copy display /syncWithVar="selState"/ filename="MyList.xmlui"
<Component name="MyList">
  <List
    syncWithVar="selState"
    data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
  >
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</Component>
---desc
Change the selection in one of the lists and check how it is synced.
```

%-PROP-END

%-EVENT-START selectionDidChange

The handler receives an array of the selected items. If multi-row selection is disabled,
the array will contain zero or one item.

```xmlui copy {4}
<App var.selection="">
  <Text>Selected: {selection}</Text>
  <List data='{[...]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    onSelectionDidChange="(items) => selection = items.map(i => i.name).join(', ')">
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: selectionDidChange"
<App var.selection="">
  <Text>Selected: {selection || "(none)"}</Text>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    onSelectionDidChange="(items) => selection = items.map(i => i.name).join(', ')">
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-EVENT-END

%-EVENT-START rowDoubleClick

This event is triggered when a list row is double-clicked. The handler receives the row's data
item as its only argument.

```xmlui copy {3}
<App var.lastClicked="">
  <Text>Double-clicked: {lastClicked}</Text>
  <List data='{[...]}' onRowDoubleClick="(item) => lastClicked = item.name">
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: rowDoubleClick"
<App var.lastClicked="">
  <Text>Double-clicked: {lastClicked || "(none)"}</Text>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}' onRowDoubleClick="(item) => lastClicked = item.name">
    <Card>{$item.name} — {$item.category}</Card>
  </List>
</App>
```

%-EVENT-END

%-EVENT-START scroll

This event fires as the user scrolls the list. The handler receives an object describing the
current scroll state: `scrollTop` (the current scroll offset), `scrollHeight` (the total
scrollable size), `viewportSize` (the visible size), and `atEnd` (`true` when the list is
scrolled to within ~1.5px of the bottom).

The object also includes `visibleRange` and `itemCount`, which you can use to display a range such as `234-245 of 1000`.

The event fires only for user-driven scrolls; the list's own programmatic scrolls and its
`scrollAnchor="bottom"` auto-follow do **not** trigger it. This makes it suitable for
implementing follow-newest plus read-pause: track `atEnd` from this event, and when new data
arrives call [`scrollToBottom()`](#scrolltobottom) only while the user is still at the end.

```xmlui copy {4}
<App var.atBottom="{true}">
  <Text>At bottom: {atBottom}</Text>
  <List
    data='{[...]}'
    scrollAnchor="bottom"
    onScroll="(e) => atBottom = e.atEnd">
    <Text>{$item.name}</Text>
  </List>
</App>
```

%-EVENT-END

%-EVENT-START selectAllAction

```xmlui copy {4}
<App var.log="">
  <Text>{log}</Text>
  <List
    data='{[...]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    onSelectAllAction="(row, items, ids) =>
      log = 'Selected all: ' + ids.join(', ')
    ">
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: selectAllAction"
<App var.log="">
  <Text>{log || "Press Ctrl+A / Cmd+A after clicking a row"}</Text>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    onSelectAllAction="(row, items, ids) => log = 'Selected ' + ids.length + ' items: ' + ids.join(', ')">
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-EVENT-END

%-EVENT-START cutAction

See also [`copyAction`](#copyaction), [`pasteAction`](#pasteaction), and [`deleteAction`](#deleteaction) for the other keyboard-triggered events.

%-EVENT-END

%-EVENT-START copyAction

```xmlui copy {4}
<App var.log="">
  <Text>{log}</Text>
  <List data='{[...]}' rowsSelectable="true"
    onCopyAction="(row, items, ids) => log = 'Copied: ' + ids.join(', ')">
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: copyAction"
<App var.log="">
  <Text>{log || "Select a row then press Ctrl+C / Cmd+C"}</Text>
  <List data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    onCopyAction="(row, items, ids) => log = 'Copied IDs: ' + ids.join(', ')">
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-EVENT-END

%-EVENT-START pasteAction

See [`copyAction`](#copyaction) for a similar example.

%-EVENT-END

%-EVENT-START deleteAction

See [`copyAction`](#copyaction) for a similar example.

%-EVENT-END

%-STYLE-START

`List` supports the following theme variables for customizing selection colors and the
appearance of selection checkboxes.

**Selection colors:**

| Theme variable                         | Default              |
| :------------------------------------- | :------------------- |
| `backgroundColor-List`                 | `$backgroundColor`   |
| `backgroundColor-selected-List`        | `$color-primary-100` |
| `backgroundColor-selected-List--hover` | `$color-primary-100` |
| `backgroundColor-row-List--hover`      | `$color-primary-50`  |

**Selection checkbox appearance** — each variable falls back to the equivalent `Checkbox`
component theme variable when not explicitly set, so the checkboxes automatically
follow your form input styling:

| Theme variable                                     | Fallback                             |
| :------------------------------------------------- | :----------------------------------- |
| `borderRadius-selectionCheckbox-List`              | `borderRadius-Checkbox`              |
| `borderColor-selectionCheckbox-List`               | `borderColor-Checkbox`               |
| `backgroundColor-selectionCheckbox-List`           | `backgroundColor-Checkbox`           |
| `borderColor-checked-selectionCheckbox-List`       | `borderColor-checked-Checkbox`       |
| `backgroundColor-checked-selectionCheckbox-List`   | `backgroundColor-checked-Checkbox`   |
| `backgroundColor-indicator-selectionCheckbox-List` | `backgroundColor-indicator-Checkbox` |
| `outlineWidth-selectionCheckbox-List--focus`       | `outlineWidth-Checkbox--focus`       |
| `outlineColor-selectionCheckbox-List--focus`       | `outlineColor-Checkbox--focus`       |
| `outlineStyle-selectionCheckbox-List--focus`       | `outlineStyle-Checkbox--focus`       |
| `outlineOffset-selectionCheckbox-List--focus`      | `outlineOffset-Checkbox--focus`      |

%-STYLE-END

%-API-START getVisibleRange

Use `getVisibleRange()` with `getItemCount()`, or read the same values from the `scroll` event, to display the currently visible item range.

```xmlui-pg copy display name="Example: visible range display" height="420px"
<App
  scrollWholePage="false"
  var.itemCount="{0}"
  var.range="{{ startIndex: -1, endIndex: -1 }}">
  <Text
    variant="strong"
    value="{range.startIndex < 0
      ? 'No items'
      : (range.startIndex + 1) + '-'
        + (range.endIndex + 1) + ' of ' + itemCount}"
  />
  <List
    id="list"
    height="*"
    onScroll="(e) => { range = e.visibleRange; itemCount = e.itemCount }"
    onVisibleRangeDidChange="(r) => {
      range = r;
      itemCount = list.getItemCount()
    }"
    data="{Array.from({ length: 1000 }, (_, i) => ({
      id: i + 1,
      name: 'Item ' + (i + 1),
      category: i % 2 === 0 ? 'Even' : 'Odd',
    }))}">
    <Text value="{$item.name + ' - ' + $item.category}" />
  </List>
</App>
```

%-API-END

%-API-START scrollToBottom

The following example demonstrates `scrollToBottom` and all the other scroll methods:

`scrollToBottom()` scrolls the list's resolved scroll container to its absolute end. When the `List` has its own bounded viewport, such as an explicit `height` or `maxHeight`, that viewport scrolls. In an outside-scroll arrangement, where the `List` has no bounded height and a parent element provides the scrolling viewport, the method scrolls that nearest overflow ancestor instead. It does not scroll an unrelated page or application shell scroller; scroll that outer container directly if it is the one the user sees moving.

`scrollAnchor="bottom"` uses the same bottom target for initial positioning and auto-follow as rows are appended, but it is declarative state, not a replacement for imperative calls. Use `scrollAnchor` when the list should stay pinned to the newest content, and `scrollToBottom()` when a user action or handler should jump to the end once.

```xmlui-pg copy display name="Example: data API Call" height="400px"
<App layout="condensed-sticky" scrollWholePage="false">
  <AppHeader>
    <HStack>
      <Button onClick="myList.scrollToBottom()">Scroll to Bottom</Button>
      <Button onClick="myList.scrollToTop()">Scroll to Top</Button>
      <Button onClick="myList.scrollToIndex(25)">Scroll to #25</Button>
      <Button onClick="myList.scrollToId('item-40')">Scroll to ID 'item-40'</Button>
    </HStack>
  </AppHeader>
  <List
    id="myList"
    height="*"
    data="{
      Array.from({ length: 100 })
      .map((_, i) => ({id: 'item-' + i, value: 'Item #' + i}))
    }">
    <property name="itemTemplate">
      <Card>
        <Text value="{$item.value}" />
      </Card>
    </property>
  </List>
</App>
```

%-API-END

%-API-START scrollToTop

`scrollToTop()` scrolls the list's resolved scroll container to its absolute start. When the `List` owns its viewport, that means the top of the list. In an outside-scroll arrangement, where a parent element is the scrolling viewport, the call targets that nearest overflow ancestor and scrolls past any content that appears above the `List` inside the same scroller.

`scrollAnchor="top"` is the default initial anchor. It keeps the list positioned from the top during its own layout work, while `scrollToTop()` is the imperative API to jump the active list scroller back to the start. If your UI uses a separate page-level scroller outside the `List`'s resolved scroll parent, call that container's scrolling API instead.

See the [`scrollToBottom`](#scrolltobottom) example.

%-API-END

%-API-START scrollToIndex

`scrollToIndex(index, options?)` takes an optional second argument `{ align, offset }`. `align` chooses where the row lands: `start` (the default, the row's top at the top of the viewport), `center`, `end` (the row's bottom at the bottom of the viewport) or `nearest` (no scroll if the row is already fully visible). `offset` is added to the final scroll position in pixels. Calling without options is unchanged, because `align: "start"` is the default; it does not fix a row whose top is covered by a sticky header above the list, which is what a negative `offset` (for example `{ offset: -48 }`) is for.

The rows in this example vary in height, so the four alignments land differently:

```xmlui-pg copy display name="Example: scrollToIndex alignment" height="400px"
<App>
  <HStack>
    <Button onClick="myList.scrollToIndex(40)">Start</Button>
    <Button onClick="myList.scrollToIndex(40, { align: 'center' })">Center</Button>
    <Button onClick="myList.scrollToIndex(40, { align: 'end' })">End</Button>
    <Button onClick="myList.scrollToIndex(40, { offset: -48 })">Start, offset -48</Button>
  </HStack>
  <List
    id="myList"
    height="400px"
    data="{Array.from({ length: 100 }).map((_, i) => ({ id: 'item-' + i, value: 'Item #' + i }))}">
    <Card height="{40 + ($itemIndex % 4) * 20}px">
      <Text value="{$item.value}" />
    </Card>
  </List>
</App>
```

%-API-END

%-API-START scrollToId

`scrollToId(id, options?)` accepts the same `options` as [`scrollToIndex`](#scrolltoindex); see its example for the effect of `align` and `offset`.

%-API-END

%-API-START clearSelection

The following example demonstrates `clearSelection` and the other selection API methods:

```xmlui copy /clearSelection()/ /selectId([0, 2])/ /selectAll()/
<App>
  <HStack>
    <Button label="Select all" onClick="list.selectAll()" />
    <Button label="Select 0, 2" onClick="list.selectId([0, 2])" />
    <Button label="Clear" onClick="list.clearSelection()" />
  </HStack>
  <List
    id="list"
    data='{[...]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    onSelectionDidChange="(items) => selection = items.map(i => i.id).join(', ')"
  >
    <Text>{$item.name}</Text>
  </List>
</App>
```

```xmlui-pg name="Example: clearSelection"
<App var.selection="">
  <Text>Selected IDs: {selection || "(none)"}</Text>
  <HStack>
    <Button label="Select all" onClick="list.selectAll()" />
    <Button label="Select 0, 2" onClick="list.selectId([0, 2])" />
    <Button label="Clear" onClick="list.clearSelection()" />
  </HStack>
  <List id="list" data='{[
  { id: 0, name: "Apples", category: "fruits" },
  { id: 1, name: "Bananas", category: "fruits" },
  { id: 2, name: "Carrots", category: "vegetables" },
  { id: 3, name: "Spinach", category: "vegetables" }
]}'
    rowsSelectable="true"
    enableMultiRowSelection="true"
    onSelectionDidChange="(items) => selection = items.map(i => i.id).join(', ')">
    <Text>{$item.name} — {$item.category}</Text>
  </List>
</App>
```

%-API-END

%-API-START getSelectedIds

(See the [example](#clearselection) at the `clearSelection` method)

%-API-END

%-API-START getSelectedItems

(See the [example](#clearselection) at the `clearSelection` method)

%-API-END

%-API-START selectAll

(See the [example](#clearselection) at the `clearSelection` method)

%-API-END

%-API-START selectId

(See the [example](#clearselection) at the `clearSelection` method)

%-API-END
