# Sibyl

Sibyl is the functional library available inside DATILANDIA's JavaScript
scripts. It works on rows (plain objects or any iterable) and provides a fluent,
lazy and immutable pipeline plus plain function factories, aggregations and
small value utilities.

There is no parser, `eval`, `new Function`, compiler or interpreter: every
operation is a normal JavaScript function.

## Files

| File | Purpose |
| --- | --- |
| `sibyl.js` | The library (classic script and CommonJS module). |
| `sibyl.ebnf` | Descriptive EBNF specification of the API. |
| `sibyl.test.js` | Test suite (core + code-sample categories). |
| `sibyl.test.html` | Browser test runner. |
| `sibyl.node.js` | Node test runner. |
| `README.md` | This guide. |
| `ejemplos.md` | Examples that explore the API. |

## Loading

Browser:

```html
<script src="sibyl.js"></script>
<script src="sibyl.test.js"></script>
<script>
  runSibylTests().then(console.log);
</script>
```

Node:

```js
require("./sibyl.js");
const Sibyl = globalThis.Sibyl;
```

DATILANDIA loads `sibyl.js` before the engine. Inside a script the following
names are available as parameters and globals:

- `sibyl(data)` — callable entry point.
- `Sibyl` — frozen namespace with every function.
- `from(data)` — alias of the callable entry point.

## Three equivalent styles

```js
// 1. Fluent interface
const result = sibyl(rows)
  .filter((row) => row.active)
  .map((row) => ({ id: row.id, total: row.price * 2 }))
  .orderBy([(row) => row.total, "desc"])
  .take(5)
  .toArray();

// 2. Function factories
const active = Sibyl.filter((row) => row.active);
const totals = Sibyl.map((row) => ({ id: row.id, total: row.price * 2 }));
const result2 = active(sibyl(rows)).apply(totals).toArray();

// 3. Composition
const top = Sibyl.pipe(active, totals, Sibyl.take(5));
const result3 = top(rows).toArray();
```

Every step returns a new `Flow`; the source is never mutated. Steps are lazy:
nothing runs until a terminal (`toArray`, `count`, `reduce`, …) consumes the flow.
`Flow` is re-iterable, so a saved flow can be traversed again.

## Steps

| Family | Functions |
| --- | --- |
| Rows | `filter`, `map`, `pluck`, `flatMap`, `unnest`, `explode`, `takeWhile`, `skipWhile`, `distinct`, `uniq`, `unique`, `uniqWith`, `compact`, `reject` |
| Sequence | `tail`, `reverse`, `slice`, `chunk`, `batch`, `flatten`, `flattenDeep`, `fill`, `dropRight`, `initial`, `takeRight`, `take`, `skip`, `drop` |
| Sets | `union`, `concat`, `unionBy`, `intersect`, `except`, `difference`, `without`, `pull` |
| Columns | `rename`, `pick`, `pickBy`, `omit`, `derive`, `project`, `select` |
| Nulls | `dropNulls`, `fillNull` |
| Grouping | `group`, `aggregate`, `groupBy` |
| Joins | `join`, `joinBy`, `crossJoin` |
| Ordering | `sort`, `sortBy`, `orderBy` |
| Pivot / branching | `pivot`, `tee` |
| Composition / debug | `pipe`, `use`, `apply`, `tap`, `peek`, `debug` |

`pick`, `omit` and `pickBy` are dual: with an object as first argument they
return a new object; with column names or a predicate they return a step.

## Terminals

`toArray`, `first`, `head`, `last`, `count`, `find`, `findIndex`, `indexOf`,
`lastIndexOf`, `includes`, `every`, `some`, `size`, `sample`, `minBy`, `maxBy`,
`keyBy`, `toObject`, `reduce`, `reduceRight`, `forEach`, `each`.

`first` and `last` are also aggregates when their first argument is an array.

## Aggregations

All receive rows and an optional accessor:

`count`, `sum`, `avg`, `min`, `max`, `countDistinct`, `median`, `percentile`,
`stddev`, `first`, `last`, `collect`, `stringAgg`.

```js
Sibyl.sum(rows, (row) => row.amount);
Sibyl.percentile(rows, 90, (row) => row.duration);
Sibyl.stringAgg(rows, (row) => row.name, " · ");
```

`collect` keeps nullish values; `stringAgg` skips them. `countDistinct` counts
non-nullish values. `stddev` is the population standard deviation.

## Joins

```js
// Nested-loop predicate join: O(n·m)
rows.join(other, (left, right) => left.id === right.id, "inner");

// Hash join with key functions: O(n+m) average
rows.join(other, {
  left: (row) => row.id,
  right: (row) => row.parent_id,
}, "left");

// Same as the object form
rows.joinBy(other, (row) => row.id, (row) => row.parent_id, "left");

// Cartesian product
rows.crossJoin(other);
```

Kinds: `inner`, `left`, `right`, `full`, `cross`, `semi`, `anti`.
Composite keys can be arrays or objects returned by the key functions.

## Debug

`debug(label?, logger?)` is a lazy step that logs every row and passes it
through unchanged. It works inside `pipe`, `apply` and the fluent interface:

```js
const result = Sibyl.pipe(
  Sibyl.filter((row) => row.active),
  Sibyl.debug("active"),
  Sibyl.map((row) => row.id),
)(rows).toArray();
```

The default logger is `console.log`; pass a custom function in tests or when you
want to collect the output:

```js
const lines = [];
sibyl(rows).debug("rows", (...args) => lines.push(args)).take(2).toArray();
// lines: [["rows", row1], ["rows", row2]]
```

`debug` logs row by row, so it is safe with infinite flows. Use `tap`/`peek`
when a custom side effect is enough and no console output is wanted.

## Value utilities

Types: `isArray`, `isArrayBuffer`, `isDate`, `isFunction`, `isString`,
`isPlainObject`, `isFinite`, `isInteger`, `isNaN`, `isNil`, `isNull`,
`isUndefined`.

Values: `castArray`, `cloneDeep`, `isEmpty`, `gt`, `gte`, `coalesce`.

Objects: `keys`, `values`, `toPairs`, `fromPairs`, `invert`, `mapKeys`, `assign`,
`extend`, `defaults`, `has`.

Strings: `capitalize`, `lowerFirst`, `upperFirst`, `toLower`, `toUpper`, `trim`,
`padStart`, `padEnd`, `repeat`, `replace`, `split`, `startsWith`, `endsWith`.

Numbers: `clamp`, `inRange`, `random`, `range`, `times`.

Functions: `after`, `partial`, `bind`, `debounce`, `throttle`.

Utilities are plain functions, not steps. They never translate string paths:
use accessors such as `(row) => row.user?.name`.

## Semantics and errors

- Accessors are JavaScript functions. Strings such as `"user.name"` are not
  paths and throw `TypeError`.
- Steps never mutate: `rename`, `omit`, `fillNull`, joins and `fill` build new
  rows.
- `union`/`concat` concatenate without deduplicating; use `distinct` if needed.
- `distinct`, `intersect`, `except`, `without`, `join` by key and the terminal
  comparisons use structural equality (JSON) for objects and arrays.
- `dropNulls()` removes nullish rows; `dropNulls(fn, ...)` removes a row when any
  selector is nullish.
- `fillNull(value)` replaces nullish rows; `fillNull({ column: value })` fills
  top-level columns. A function as the only argument is an error.
- `chunk`/`batch` require a positive integer; `dropRight`/`initial`/`takeRight`
  require a non-negative integer.
- `flatten(depth)` never flattens strings and accepts `Infinity`.
- `orderBy` accepts selectors and `[selector, "asc" | "desc"]` pairs.
- `tee(n)` returns `n` flows that share one read of the source.
- `sample` and `random` are random by design; avoid asserting their exact value.
- `??` cannot be mixed with `||` or `&&` without parentheses, as in JavaScript.

## Tests

```bash
node sibyl.node.js
node sibyl.node.js --quiet
node sibyl.node.js --filter=join
node sibyl.node.js --json
```

Browser: open `sibyl.test.html`; it loads `sibyl.js` and `sibyl.test.js` and
runs both categories (core and code samples).

DATILANDIA embeds `sibyl.test.js` and adds a **Sibyl tests** button to its top
bar. The button runs the same suite and opens a report with the total, each
test's category, and the failures; the report can be repeated and copied.

The suite covers the core API and the examples in `ejemplos.md`, including the
documented error cases.

## Specification

`sibyl.ebnf` is the descriptive EBNF of the API: program shape, fluent pipeline,
function factories, every step signature, terminals, aggregations, value
utilities, expressions and semantic restrictions. DATILANDIA's help includes a
rendered copy of the grammar and a usage guide.
