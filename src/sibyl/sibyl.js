// SIBYL - classic script (no imports, no build step).
//
// Load it with <script src="sibyl.js"></script> and use the global Sibyl
// namespace (or the callable aliases `sibyl` / `from`). In Node, the same file
// is a CommonJS module: require("./sibyl.js").
//
// Files: sibyl.ebnf (specification), sibyl.test.js (test suite),
// sibyl.test.html (browser runner), sibyl.node.js (Node runner),
// README.md (usage guide) and ejemplos.md (examples).
//
// Design: every operator is a *function factory*. `filter(pred)` does not
// process data; it returns a function (Flow | iterable) -> Flow. Those
// generated functions can be stored, reused, composed with pipe(), or applied
// through the fluent interface:
//
//   const onlyActive = Sibyl.filter((row) => row.active);
//   from(rows).apply(onlyActive).take(5).toArray();
//
// There is no parser, no eval, no new Function, no translation, no compiler
// and no interpreter. Specifiers are plain JavaScript functions; string paths
// are rejected with TypeError.

(function (global) {
  "use strict";

  // ---------- iterable utilities ----------

  const isIterable = (value) =>
    value != null && typeof value[Symbol.iterator] === "function";

  /** True for plain records ({...} or Object.create(null)), not arrays/dates. */
  const isPlainObject = (value) => {
    if (value === null || typeof value !== "object") return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  };

  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  const toIterable = (value, name) => {
    if (!isIterable(value)) {
      throw new TypeError(
        `${name}() requires an iterable (Array, Set, generator, Flow, ...); ` +
          `got ${value === null ? "null" : typeof value}.`,
      );
    }
    return value;
  };

  /** Re-iterable lazy iterable: each iteration starts a fresh generator. */
  const lazy = (generatorFactory) => ({
    [Symbol.iterator]: generatorFactory,
  });

  /** Coerces a specifier to a function. Strings are never translated. */
  const asFn = (value, name) => {
    if (typeof value === "function") return value;
    throw new TypeError(
      `${name}() only accepts functions; got ${value === null ? "null" : typeof value}. ` +
        `String paths are not translated: use an accessor such as ` +
        `(row) => row.user?.name instead of "user.name".`,
    );
  };

  /** Compiles { column: fn } once, instead of once per row. */
  const asObjectOfFns = (spec, name) => {
    if (spec === null || typeof spec !== "object") {
      throw new TypeError(
        `${name}() expects an object of functions; got ${spec === null ? "null" : typeof spec}.`,
      );
    }
    const entries = Object.entries(spec).map(([key, fn]) => [key, asFn(fn, name)]);
    return (row) => Object.fromEntries(entries.map(([key, fn]) => [key, fn(row)]));
  };

  /** Same semantics as JS ?? but usable as a plain function. */
  const coalesce = (...values) =>
    values.find((value) => value !== null && value !== undefined) ?? null;

  const compareValues = (a, b) => {
    if (a == null && b == null) return 0;
    if (a == null) return 1; // nulls last in ascending order
    if (b == null) return -1;
    return a < b ? -1 : a > b ? 1 : 0;
  };

  // ---------- value utilities (native JavaScript, without wrappers) ----------
  //
  // These mirror the "You don't need Lodash/Underscore" list. They are plain
  // functions: no chaining, no string paths and no mutation of their inputs.

  // type predicates
  const isArray = Array.isArray;
  const isArrayBuffer = (value) =>
    typeof ArrayBuffer === "function" && value instanceof ArrayBuffer;
  const isDate = (value) => value instanceof Date;
  const isFunction = (value) => typeof value === "function";
  const isString = (value) => typeof value === "string";
  const isFinite = Number.isFinite;
  const isInteger = Number.isInteger;
  const isNaN = Number.isNaN;
  const isNil = (value) => value === null || value === undefined;
  const isNull = (value) => value === null;
  const isUndefined = (value) => value === undefined;

  /** Wraps a value in an array unless it already is one (undefined -> [undefined]). */
  const castArray = (...args) => {
    if (args.length === 0) return [];
    return Array.isArray(args[0]) ? args[0] : [args[0]];
  };

  /** True when a value has no elements: nullish, "", [], {}, Map/Set empty... */
  const isEmpty = (value) => {
    if (value == null) return true;
    if (typeof value === "string" || Array.isArray(value)) return value.length === 0;
    if (value instanceof Map || value instanceof Set) return value.size === 0;
    if (isPlainObject(value)) return Object.keys(value).length === 0;
    if (isIterable(value)) {
      for (const _ of value) return false;
      return true;
    }
    return true;
  };

  /** Recursive, cycle-safe copy of arrays, plain objects, Map, Set and Date. */
  const cloneDeep = (value, seen = new WeakMap()) => {
    if (value === null || typeof value !== "object") return value;
    if (seen.has(value)) return seen.get(value);
    if (value instanceof Date) return new Date(value.getTime());
    if (value instanceof Map) {
      const out = new Map();
      seen.set(value, out);
      for (const [key, item] of value) out.set(cloneDeep(key, seen), cloneDeep(item, seen));
      return out;
    }
    if (value instanceof Set) {
      const out = new Set();
      seen.set(value, out);
      for (const item of value) out.add(cloneDeep(item, seen));
      return out;
    }
    if (Array.isArray(value)) {
      const out = [];
      seen.set(value, out);
      for (const item of value) out.push(cloneDeep(item, seen));
      return out;
    }
    const out = Object.create(Object.getPrototypeOf(value));
    seen.set(value, out);
    for (const [key, item] of Object.entries(value)) out[key] = cloneDeep(item, seen);
    return out;
  };

  const gt = (value, other) => value > other;
  const gte = (value, other) => value >= other;

  // object utilities (top level only: string paths do not exist in sibyl)
  const keys = (object) => (object == null ? [] : Object.keys(object));
  const values = (object) => (object == null ? [] : Object.values(object));
  const toPairs = (object) => (object == null ? [] : Object.entries(object));
  const fromPairs = (pairs) => Object.fromEntries(toIterable(pairs, "fromPairs"));

  const invert = (object) => {
    const out = {};
    for (const [key, value] of Object.entries(object ?? {})) out[String(value)] = key;
    return out;
  };

  const mapKeys = (object, iteratee) => {
    const renameKey = asFn(iteratee, "mapKeys");
    const out = {};
    for (const [key, value] of Object.entries(object ?? {})) {
      out[String(renameKey(value, key))] = value;
    }
    return out;
  };

  /** Shallow merge into a new object (Object.assign without mutating inputs). */
  const assign = (...sources) =>
    Object.assign({}, ...sources.filter((source) => source != null));
  const extend = assign; // underscore alias

  /** Fills missing or undefined keys from left to right; the first value wins. */
  const defaults = (...sources) => {
    const out = {};
    for (const source of sources) {
      if (source == null) continue;
      for (const [key, value] of Object.entries(source)) {
        if (!hasOwn(out, key) || out[key] === undefined) out[key] = value;
      }
    }
    return out;
  };

  /** Own enumerable property check (no nested paths). */
  const has = (object, key) =>
    object != null &&
    (typeof object === "object" || typeof object === "function") &&
    hasOwn(object, key);

  // string utilities
  const textOf = (value) => String(value);

  const capitalize = (value) => {
    const text = textOf(value).toLowerCase();
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  const lowerFirst = (value) => {
    const text = textOf(value);
    return text.charAt(0).toLowerCase() + text.slice(1);
  };

  const upperFirst = (value) => {
    const text = textOf(value);
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  const toLower = (value) => textOf(value).toLowerCase();
  const toUpper = (value) => textOf(value).toUpperCase();

  const trim = (value, chars) => {
    const text = textOf(value);
    if (chars == null) return text.trim();
    const set = new Set(String(chars));
    let start = 0;
    let end = text.length;
    while (start < end && set.has(text[start])) start += 1;
    while (end > start && set.has(text[end - 1])) end -= 1;
    return text.slice(start, end);
  };

  const padStart = (value, length, chars = " ") =>
    textOf(value).padStart(Number(length), chars);
  const padEnd = (value, length, chars = " ") =>
    textOf(value).padEnd(Number(length), chars);
  const repeat = (value, count) => textOf(value).repeat(Number(count));
  const replace = (value, pattern, replacement) =>
    textOf(value).replace(pattern, replacement);
  const split = (value, separator, limit) => textOf(value).split(separator, limit);
  const startsWith = (value, target, position) =>
    textOf(value).startsWith(target, position);
  const endsWith = (value, target, length) => textOf(value).endsWith(target, length);

  // number utilities
  /** Limits a number to [lower, upper]; clamp(value, upper) when only two args. */
  const clamp = (value, lower, upper) => {
    let min = lower;
    let max = upper;
    if (max === undefined) {
      max = min;
      min = undefined;
    }
    let result = Number(value);
    if (min !== undefined) result = Math.max(result, Number(min));
    if (max !== undefined) result = Math.min(result, Number(max));
    return result;
  };

  /** True when value is in [start, end) (or [end, start) for reversed bounds). */
  const inRange = (value, start, end) => {
    let from = start;
    let to = end;
    if (to === undefined) {
      to = from;
      from = 0;
    }
    const number = Number(value);
    const lower = Math.min(Number(from), Number(to));
    const upper = Math.max(Number(from), Number(to));
    return number >= lower && number < upper;
  };

  /** Random number: integer and inclusive by default, float in [min, max) otherwise. */
  const random = (start, end, floating = false) => {
    let from = start;
    let to = end;
    if (from === undefined) {
      from = 0;
      to = 1;
    } else if (to === undefined) {
      to = from;
      from = 0;
    }
    const min = Number(from);
    const max = Number(to);
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      throw new TypeError("random() expects finite numbers.");
    }
    const lower = Math.min(min, max);
    const upper = Math.max(min, max);
    if (floating || !Number.isInteger(min) || !Number.isInteger(max)) {
      return Math.random() * (upper - lower) + lower;
    }
    return Math.floor(Math.random() * (upper - lower + 1)) + lower;
  };

  /** Array of numbers from start (inclusive) to end (exclusive), like _.range. */
  const range = (start, end, stepSize) => {
    let from = start;
    let to = end;
    let by = stepSize;
    if (to === undefined) {
      to = from;
      from = 0;
    }
    if (by === undefined) by = from <= to ? 1 : -1;
    const first = Number(from);
    const last = Number(to);
    const increment = Number(by);
    if (!Number.isFinite(first) || !Number.isFinite(last) || !Number.isFinite(increment)) {
      throw new TypeError("range() expects finite numbers.");
    }
    if (increment === 0) {
      throw new TypeError("range() expects a non-zero step.");
    }
    const out = [];
    if (increment > 0) {
      for (let value = first; value < last; value += increment) out.push(value);
    } else {
      for (let value = first; value > last; value += increment) out.push(value);
    }
    return out;
  };

  /** Array of n values produced by iteratee(index); undefined values without iteratee. */
  const times = (count, iteratee) => {
    const total = Number(count);
    if (!Number.isInteger(total) || total < 0) {
      throw new TypeError(`times() expects a non-negative integer; got ${String(count)}.`);
    }
    const produce = iteratee == null ? () => undefined : asFn(iteratee, "times");
    return Array.from({ length: total }, (_, index) => produce(index));
  };

  // function utilities
  /** Calls fn from the nth invocation onward; earlier calls return undefined. */
  const after = (count, fn) => {
    const total = Number(count);
    const action = asFn(fn, "after");
    if (!Number.isInteger(total) || total < 0) {
      throw new TypeError(`after() expects a non-negative integer; got ${String(count)}.`);
    }
    let calls = 0;
    return function (...args) {
      calls += 1;
      if (calls >= total) return action.apply(this, args);
      return undefined;
    };
  };

  /** Binds leading arguments while keeping the call-time this and tail args. */
  const partial = (fn, ...bound) => {
    const action = asFn(fn, "partial");
    return function (...args) {
      return action.apply(this, [...bound, ...args]);
    };
  };

  /** bind(fn, thisArg, ...args) without mutating the original function. */
  const bind = (fn, thisArg, ...bound) => {
    const action = asFn(fn, "bind");
    return function (...args) {
      return action.apply(thisArg, [...bound, ...args]);
    };
  };

  /** Trailing debounce; exposes cancel() and flush(). */
  const debounce = (fn, wait = 0) => {
    const action = asFn(fn, "debounce");
    const delay = Number(wait);
    if (!Number.isFinite(delay) || delay < 0) {
      throw new TypeError(`debounce() expects a non-negative wait; got ${String(wait)}.`);
    }
    let timer = null;
    let lastArgs = null;
    let lastThis = null;
    let result;

    const invoke = () => {
      timer = null;
      if (lastArgs === null) return result;
      const args = lastArgs;
      const context = lastThis;
      lastArgs = null;
      lastThis = null;
      result = action.apply(context, args);
      return result;
    };

    const debounced = function (...args) {
      lastArgs = args;
      lastThis = this;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(invoke, delay);
      return result;
    };

    debounced.cancel = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      lastArgs = null;
      lastThis = null;
    };

    debounced.flush = () => {
      if (timer === null) return result;
      clearTimeout(timer);
      return invoke();
    };

    return debounced;
  };

  /** Throttle with a leading call and at most one trailing call; exposes cancel(). */
  const throttle = (fn, wait = 0) => {
    const action = asFn(fn, "throttle");
    const delay = Number(wait);
    if (!Number.isFinite(delay) || delay < 0) {
      throw new TypeError(`throttle() expects a non-negative wait; got ${String(wait)}.`);
    }
    let timer = null;
    let lastCall = 0;
    let trailingArgs = null;
    let trailingThis = null;
    let result;

    const invoke = (context, args) => {
      lastCall = Date.now();
      result = action.apply(context, args);
      return result;
    };

    const throttled = function (...args) {
      const now = Date.now();
      const remaining = delay - (now - lastCall);

      if (remaining <= 0) {
        if (timer !== null) clearTimeout(timer);
        timer = null;
        trailingArgs = null;
        trailingThis = null;
        return invoke(this, args);
      }

      trailingArgs = args;
      trailingThis = this;
      if (timer === null) {
        timer = setTimeout(() => {
          timer = null;
          const context = trailingThis;
          const pending = trailingArgs;
          trailingThis = null;
          trailingArgs = null;
          invoke(context, pending);
        }, remaining);
      }
      return result;
    };

    throttled.cancel = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      trailingArgs = null;
      trailingThis = null;
      lastCall = 0;
    };

    return throttled;
  };

  // ---------- aggregation functions (receive an iterable of rows) ----------

  const identity = (value) => value;

  /**
   * Canonical key for distinct/set operations and hash joins. Objects and
   * arrays compare structurally (JSON); primitives compare by type and value.
   */
  const keyOf = (value) => {
    if (value === null) return "null";

    switch (typeof value) {
      case "string":
        return "string:" + value;
      case "number":
        return "number:" + String(value);
      case "boolean":
        return "boolean:" + String(value);
      case "undefined":
        return "undefined";
      case "bigint":
        return "bigint:" + String(value);
      case "symbol":
        return "symbol:" + String(value);
      case "function":
        return "function:" + String(value);
      default:
        try {
          return "object:" + JSON.stringify(value);
        } catch {
          return "object:" + String(value);
        }
    }
  };

  const nums = (rows, accessor, name) => {
    const pick = accessor == null ? identity : asFn(accessor, name);
    const values = [];
    for (const row of toIterable(rows, name)) {
      const value = pick(row);
      if (value != null) values.push(value);
    }
    return values;
  };

  /** Number of rows. Works as a group aggregate and as a terminal function. */
  const count = (rows) => {
    let total = 0;
    for (const _ of toIterable(rows, "count")) total += 1;
    return total;
  };

  const sum = (rows, accessor) =>
    nums(rows, accessor, "sum").reduce((total, value) => total + value, 0);

  const avg = (rows, accessor) => {
    const values = nums(rows, accessor, "avg");
    return values.length
      ? values.reduce((total, value) => total + value, 0) / values.length
      : null;
  };

  const min = (rows, accessor) => {
    let result = null;
    for (const value of nums(rows, accessor, "min")) {
      if (result === null || value < result) result = value;
    }
    return result;
  };

  const max = (rows, accessor) => {
    let result = null;
    for (const value of nums(rows, accessor, "max")) {
      if (result === null || value > result) result = value;
    }
    return result;
  };

  /** Number of distinct non-nullish values. NULL counts as absent. */
  const countDistinct = (rows, accessor) => {
    const pick = accessor == null ? identity : asFn(accessor, "countDistinct");
    const seen = new Set();
    for (const row of toIterable(rows, "countDistinct")) {
      const value = pick(row);
      if (value == null) continue;
      seen.add(keyOf(value));
    }
    return seen.size;
  };

  const sortedNums = (rows, accessor, name) =>
    nums(rows, accessor, name).sort((a, b) => a - b);

  const median = (rows, accessor) => {
    const values = sortedNums(rows, accessor, "median");
    if (!values.length) return null;
    const middle = Math.floor(values.length / 2);
    return values.length % 2
      ? values[middle]
      : (values[middle - 1] + values[middle]) / 2;
  };

  /** Percentile with linear interpolation (0 = min, 50 = median, 100 = max). */
  const percentile = (rows, percent, accessor) => {
    const p = Number(percent);
    if (!Number.isFinite(p) || p < 0 || p > 100) {
      throw new TypeError(
        `percentile() expects a number between 0 and 100; got ${String(percent)}.`,
      );
    }
    const values = sortedNums(rows, accessor, "percentile");
    if (!values.length) return null;
    const rank = ((values.length - 1) * p) / 100;
    const lower = Math.floor(rank);
    const upper = Math.ceil(rank);
    return lower === upper
      ? values[lower]
      : values[lower] + (values[upper] - values[lower]) * (rank - lower);
  };

  /** Population standard deviation (divide by n). */
  const stddev = (rows, accessor) => {
    const values = nums(rows, accessor, "stddev");
    if (!values.length) return null;
    const mean = values.reduce((total, value) => total + value, 0) / values.length;
    const variance =
      values.reduce((total, value) => total + (value - mean) ** 2, 0) / values.length;
    return Math.sqrt(variance);
  };

  /** Array of values, including nullish values (nothing is dropped). */
  const collect = (rows, accessor) => {
    const pick = accessor == null ? identity : asFn(accessor, "collect");
    const out = [];
    for (const row of toIterable(rows, "collect")) out.push(pick(row));
    return out;
  };

  /**
   * stringAgg(rows[, accessor][, separator]) joins non-nullish values.
   * The separator defaults to ",". If the second argument is a string it is
   * used as the separator and the values are the rows themselves.
   */
  const stringAgg = (rows, accessorOrSeparator, maybeSeparator) => {
    let accessor = null;
    let separator = ",";

    if (typeof accessorOrSeparator === "string") {
      separator = accessorOrSeparator;
    } else {
      if (accessorOrSeparator != null) {
        accessor = asFn(accessorOrSeparator, "stringAgg");
      }
      if (maybeSeparator != null) separator = String(maybeSeparator);
    }

    const pick = accessor ?? identity;
    const parts = [];
    for (const row of toIterable(rows, "stringAgg")) {
      const value = pick(row);
      if (value != null) parts.push(String(value));
    }
    return parts.join(separator);
  };

  const firstValue = (rows, accessor) => {
    const pick = accessor == null ? identity : asFn(accessor, "first");
    for (const row of toIterable(rows, "first")) {
      const value = pick(row);
      if (value != null) return value;
    }
    return null;
  };

  const lastValue = (rows, accessor) => {
    const pick = accessor == null ? identity : asFn(accessor, "last");
    let result = null;
    for (const row of toIterable(rows, "last")) {
      const value = pick(row);
      if (value != null) result = value;
    }
    return result;
  };

  /**
   * Dual first/last:
   *   - first(flow, predicate?) / last(flow, predicate?) are terminals.
   *   - first(rows, accessor?) / last(rows, accessor?) are aggregates.
   * Flow is the marker that distinguishes the fluent/terminal context.
   */
  const first = (input, second) => {
    if (input instanceof Flow) {
      const test = second == null ? null : asFn(second, "first");
      for (const row of input) {
        if (test === null || test(row)) return row;
      }
      return undefined;
    }
    return firstValue(input, second);
  };

  const last = (input, second) => {
    if (input instanceof Flow) {
      const test = second == null ? null : asFn(second, "last");
      let result;
      for (const row of input) {
        if (test === null || test(row)) result = row;
      }
      return result;
    }
    return lastValue(input, second);
  };

  const AGGS = {
    sum,
    count,
    avg,
    min,
    max,
    countDistinct,
    median,
    stddev,
    first,
    last,
    collect,
    stringAgg,
  };

  // ---------- fluent interface ----------
  //
  // Flow is only the fluent face of the function layer: every method applies a
  // generated function to the current flow and returns a new Flow.

  class Flow {
    #src;

    constructor(iterable) {
      this.#src = toIterable(iterable, "Flow");
      Object.freeze(this); // immutability: each step returns a new Flow
    }

    static from(iterable) {
      return new Flow(iterable);
    }

    [Symbol.iterator]() {
      return this.#src[Symbol.iterator]();
    }

    // ----- lazy steps (fluent application of generated functions) -----

    /** WHERE / HAVING */
    filter(predicate) {
      return filter(predicate)(this);
    }

    /** Map: replaces the whole row. */
    map(transform) {
      return map(transform)(this);
    }

    /** PLUCK: map a single selector (lodash alias). */
    pluck(selector) {
      return map(selector)(this);
    }

    /** Flat map / UNNEST. */
    flatMap(selector) {
      return flatMap(selector)(this);
    }

    unnest(selector) {
      return flatMap(selector)(this);
    }

    explode(selector) {
      return flatMap(selector)(this);
    }

    /** Emits rows while the predicate is true, then stops. */
    takeWhile(predicate) {
      return takeWhile(predicate)(this);
    }

    /** Skips rows while the predicate is true, then emits the rest. */
    skipWhile(predicate) {
      return skipWhile(predicate)(this);
    }

    /** First row per distinct key (selector is optional). */
    distinct(selector) {
      return distinct(selector)(this);
    }

    /** First row per structural value; uniq / unique are lodash aliases. */
    uniq(selector) {
      return uniq(selector)(this);
    }

    unique(selector) {
      return uniq(selector)(this);
    }

    /** First row per custom equality comparator. */
    uniqWith(equals) {
      return uniqWith(equals)(this);
    }

    /** Flattens iterable rows (one level by default). */
    flatten(depth = 1) {
      return flatten(depth)(this);
    }

    flattenDeep() {
      return flattenDeep()(this);
    }

    /** Emits the rows in reverse order. */
    reverse() {
      return reverse()(this);
    }

    /** Portion of rows with Array#slice index semantics. */
    slice(start = 0, end = Infinity) {
      return slice(start, end)(this);
    }

    /** Removes falsy rows. */
    compact() {
      return compact()(this);
    }

    /** Complement of filter: rows that do not pass the test. */
    reject(predicate) {
      return reject(predicate)(this);
    }

    /** Concatenates this flow with more iterables. `concat` is an alias. */
    union(...others) {
      return union(...others)(this);
    }

    concat(...others) {
      return union(...others)(this);
    }

    /** Union keeping the first row per selector key. */
    unionBy(selector, ...others) {
      return unionBy(selector, ...others)(this);
    }

    /** Rows whose key also appears in other. */
    intersect(other, selector) {
      return intersect(other, selector)(this);
    }

    /** Rows whose key does not appear in other. */
    except(other, selector) {
      return except(other, selector)(this);
    }

    /** Alias of except (lodash difference). */
    difference(other, selector) {
      return except(other, selector)(this);
    }

    /** Removes rows whose value is one of the given values. */
    without(...values) {
      return without(...values)(this);
    }

    /** Immutable alias of without. */
    pull(...values) {
      return without(...values)(this);
    }

    /** Side effect per row (debugging); the row is returned unchanged. */
    tap(visitor) {
      return tap(visitor)(this);
    }

    peek(visitor) {
      return tap(visitor)(this);
    }

    /** Logs every row to the console and keeps it unchanged. */
    debug(label = "sibyl", logger) {
      return debug(label, logger)(this);
    }

    /** Groups rows into arrays of up to `size` rows. `batch` is an alias. */
    chunk(size) {
      return chunk(size)(this);
    }

    batch(size) {
      return chunk(size)(this);
    }

    /** Keeps the last n rows. */
    takeRight(count = 1) {
      return takeRight(count)(this);
    }

    /** Drops the last n rows. */
    dropRight(count = 1) {
      return dropRight(count)(this);
    }

    /** Everything but the last n rows (alias of dropRight). */
    initial(count = 1) {
      return dropRight(count)(this);
    }

    /** All rows except the first one. */
    tail() {
      return tail()(this);
    }

    /** Replaces rows in a range with a value. */
    fill(value, start = 0, end) {
      return fill(value, start, end)(this);
    }

    /** Renames columns: object { old: "new" } or function (key, value, row). */
    rename(mapping) {
      return rename(mapping)(this);
    }

    /** Keeps only the given columns (the opposite of omit). */
    pick(...fields) {
      return pick(...fields)(this);
    }

    /** Keeps columns whose value passes the test. */
    pickBy(predicate) {
      return pickBy(predicate)(this);
    }

    /** Removes columns: omit("a", "b"), omit(["a", "b"]) or a predicate. */
    omit(...fields) {
      return omit(...fields)(this);
    }

    /** Drops nullish rows, or rows with any nullish selected value. */
    dropNulls(...selectors) {
      return dropNulls(...selectors)(this);
    }

    /** Fills nullish rows or top-level columns. */
    fillNull(spec) {
      return fillNull(spec)(this);
    }

    /** SELECT *, expr: adds or overwrites columns. */
    derive(spec) {
      return derive(spec)(this);
    }

    /** SELECT: { alias: fn } objects and/or functions. */
    project(...specs) {
      return project(...specs)(this);
    }

    select(...specs) {
      return project(...specs)(this);
    }

    /** GROUP BY + aggregates. */
    group(keyFn, aggs) {
      return group(keyFn, aggs)(this);
    }

    aggregate(keyFn, aggs) {
      return group(keyFn, aggs)(this);
    }

    /** One row per group, shaped as { key, values }. */
    groupBy(selector) {
      return groupBy(selector)(this);
    }

    /** JOIN. */
    join(other, on, kind = "inner") {
      return join(other, on, kind)(this);
    }

    /** Hash join by key functions (supports composite keys). */
    joinBy(other, leftKey, rightKey, kind = "inner") {
      return joinBy(other, leftKey, rightKey, kind)(this);
    }

    /** Cartesian product with another iterable. */
    crossJoin(other) {
      return crossJoin(other)(this);
    }

    /** ORDER BY with a JavaScript comparator. */
    sort(compare) {
      return sort(compare)(this);
    }

    /** ORDER BY with a selector and optional "asc" / "desc". */
    sortBy(selector, direction = "asc") {
      return sortBy(selector, direction)(this);
    }

    /** ORDER BY with multiple [selector, "asc" | "desc"] criteria. */
    orderBy(...criteria) {
      return orderBy(...criteria)(this);
    }

    /** LIMIT. */
    take(limit) {
      return take(limit)(this);
    }

    /** OFFSET. */
    skip(offset) {
      return skip(offset)(this);
    }

    drop(offset) {
      return skip(offset)(this);
    }

    /** PIVOT: rows -> columns. */
    pivot(keyFn, columnFn, valueFn, agg = "sum") {
      return pivot(keyFn, columnFn, valueFn, agg)(this);
    }

    /** Fork: n independent flows that share one read of the source. */
    tee(n = 2) {
      return tee(n)(this);
    }

    /**
     * Applies generated functions left to right. Each function receives the
     * current flow and returns a Flow or any iterable.
     */
    pipe(...steps) {
      return pipe(...steps)(this);
    }

    /** Single-step pipe. */
    use(step) {
      return pipe(step)(this);
    }

    /** Explicit alias of pipe: the way to apply generated functions. */
    apply(...steps) {
      return pipe(...steps)(this);
    }

    // ----- terminals (trigger execution) -----

    toArray() {
      return toArray(this);
    }

    first(predicate) {
      return first(this, predicate);
    }

    last(predicate) {
      return last(this, predicate);
    }

    count() {
      return count(this);
    }

    reduce(reducer, initial) {
      return reduce(reducer, initial)(this);
    }

    forEach(visitor) {
      return forEach(visitor)(this);
    }

    each(visitor) {
      return forEach(visitor)(this);
    }

    reduceRight(reducer, initial) {
      return reduceRight(reducer, initial)(this);
    }

    find(predicate) {
      return find(this, predicate);
    }

    findIndex(predicate) {
      return findIndex(this, predicate);
    }

    indexOf(value, selector) {
      return indexOf(this, value, selector);
    }

    lastIndexOf(value, selector) {
      return lastIndexOf(this, value, selector);
    }

    includes(value, selector) {
      return includes(this, value, selector);
    }

    every(predicate) {
      return every(this, predicate);
    }

    some(predicate) {
      return some(this, predicate);
    }

    size() {
      return size(this);
    }

    sample() {
      return sample(this);
    }

    minBy(selector) {
      return minBy(this, selector);
    }

    maxBy(selector) {
      return maxBy(this, selector);
    }

    head(predicate) {
      return first(this, predicate);
    }

    keyBy(selector) {
      return keyBy(this, selector);
    }

    toObject(keyFn, valueFn) {
      return toObject(this, keyFn, valueFn);
    }
  }

  // ---------- step factories: generate (Flow | iterable) -> Flow ----------

  /**
   * Builds a step from a generator factory. The input is validated immediately
   * when the generated function is applied; rows are still produced lazily.
   */
  const step = (name, generatorFactory) => (input) => {
    const source = toIterable(input, name);
    return new Flow(lazy(() => generatorFactory(source)));
  };

  /** WHERE / HAVING: filter(predicate) -> step. */
  const filter = (predicate) => {
    const test = asFn(predicate, "filter");
    return step("filter", function* (source) {
      for (const row of source) {
        if (test(row)) yield row;
      }
    });
  };

  /** Map: map(transform) -> step. Replaces the whole row. */
  const map = (transform) => {
    const applyTransform = asFn(transform, "map");
    return step("map", function* (source) {
      for (const row of source) {
        yield applyTransform(row);
      }
    });
  };

  /** UNNEST: flatMap(selector) -> step. */
  const flatMap = (selector) => {
    const pick = asFn(selector, "flatMap");
    return step("flatMap", function* (source) {
      for (const row of source) {
        const value = pick(row);
        if (value == null) continue;
        if (typeof value !== "string" && isIterable(value)) yield* value;
        else yield value;
      }
    });
  };

  const unnest = flatMap; // alias
  const explode = flatMap; // alias

  /** DISTINCT: first row per key (selector is optional). */
  const distinct = (selector) => {
    const pick = selector == null ? identity : asFn(selector, "distinct");
    return step("distinct", function* (source) {
      const seen = new Set();
      for (const row of source) {
        const key = keyOf(pick(row));
        if (seen.has(key)) continue;
        seen.add(key);
        yield row;
      }
    });
  };

  /** UNION / CONCAT: rows from this source followed by each other source. */
  const union = (...others) => {
    const sources = others.map((other) => toIterable(other, "union"));
    return step("union", function* (source) {
      yield* source;
      for (const other of sources) yield* other;
    });
  };
  const concat = union;

  /** INTERSECT: left rows whose key also appears in other (duplicates kept). */
  const intersect = (other, selector) => {
    const pick = selector == null ? identity : asFn(selector, "intersect");
    const otherSource = toIterable(other, "intersect");
    return step("intersect", function* (source) {
      const keys = new Set();
      for (const row of otherSource) keys.add(keyOf(pick(row)));
      for (const row of source) {
        if (keys.has(keyOf(pick(row)))) yield row;
      }
    });
  };

  /** EXCEPT: left rows whose key does not appear in other (duplicates kept). */
  const except = (other, selector) => {
    const pick = selector == null ? identity : asFn(selector, "except");
    const otherSource = toIterable(other, "except");
    return step("except", function* (source) {
      const keys = new Set();
      for (const row of otherSource) keys.add(keyOf(pick(row)));
      for (const row of source) {
        if (!keys.has(keyOf(pick(row)))) yield row;
      }
    });
  };

  /** TAKE WHILE: emits while predicate is true, stops at the first false. */
  const takeWhile = (predicate) => {
    const test = asFn(predicate, "takeWhile");
    return step("takeWhile", function* (source) {
      for (const row of source) {
        if (!test(row)) return;
        yield row;
      }
    });
  };

  /** SKIP WHILE: skips while predicate is true, then emits the rest. */
  const skipWhile = (predicate) => {
    const test = asFn(predicate, "skipWhile");
    return step("skipWhile", function* (source) {
      let skipping = true;
      for (const row of source) {
        if (skipping) {
          if (test(row)) continue;
          skipping = false;
        }
        yield row;
      }
    });
  };

  /** RENAME: object { old: "new" } or function (key, value, row) => newKey. */
  const rename = (mapping) => {
    if (typeof mapping === "function") {
      const renameKey = asFn(mapping, "rename");
      return step("rename", function* (source) {
        for (const row of source) {
          if (row === null || typeof row !== "object") {
            yield row;
            continue;
          }
          const out = {};
          for (const [key, value] of Object.entries(row)) {
            out[renameKey(key, value, row)] = value;
          }
          yield out;
        }
      });
    }

    if (mapping === null || typeof mapping !== "object") {
      throw new TypeError(
        `rename() expects an object { old: "new" } or a function; got ${
          mapping === null ? "null" : typeof mapping
        }.`,
      );
    }

    const changes = new Map(
      Object.entries(mapping).map(([oldKey, newKey]) => [oldKey, String(newKey)]),
    );
    return step("rename", function* (source) {
      for (const row of source) {
        if (row === null || typeof row !== "object") {
          yield row;
          continue;
        }
        const out = {};
        for (const [key, value] of Object.entries(row)) {
          out[changes.get(key) ?? key] = value;
        }
        yield out;
      }
    });
  };

  /** Expands strings and arrays of strings into a Set of column names. */
  const columnSet = (fields) => {
    const out = new Set();
    const add = (value) => {
      if (Array.isArray(value)) value.forEach(add);
      else out.add(String(value));
    };
    fields.forEach(add);
    return out;
  };

  /**
   * OMIT: removes columns.
   *   omit("a", "b")            step: rows without those top-level columns
   *   omit(fn)                  step: (key, value, row) => boolean
   *   omit(object, "a")         value: new object without those columns
   */
  const omit = (...fields) => {
    if (fields.length > 0 && isPlainObject(fields[0])) {
      const [object, ...rest] = fields;
      const excluded = columnSet(rest);
      const out = {};
      for (const [key, value] of Object.entries(object)) {
        if (!excluded.has(key)) out[key] = value;
      }
      return out;
    }

    let predicate;
    if (fields.length === 1 && typeof fields[0] === "function") {
      predicate = asFn(fields[0], "omit");
    } else {
      const excluded = columnSet(fields);
      predicate = (key) => excluded.has(key);
    }

    return step("omit", function* (source) {
      for (const row of source) {
        if (row === null || typeof row !== "object") {
          yield row;
          continue;
        }
        const out = {};
        for (const [key, value] of Object.entries(row)) {
          if (!predicate(key, value, row)) out[key] = value;
        }
        yield out;
      }
    });
  };

  /**
   * PICK: keeps columns (the opposite of omit).
   *   pick("a", "b")            step: rows with only those top-level columns
   *   pick(object, "a")         value: new object with only those columns
   */
  const pick = (...fields) => {
    if (fields.length > 0 && isPlainObject(fields[0])) {
      const [object, ...rest] = fields;
      const included = columnSet(rest);
      const out = {};
      for (const [key, value] of Object.entries(object)) {
        if (included.has(key)) out[key] = value;
      }
      return out;
    }

    if (fields.some((field) => typeof field === "function")) {
      throw new TypeError(
        "pick() expects column names; use pickBy((value, key, row) => boolean) for a predicate.",
      );
    }

    const included = columnSet(fields);
    return step("pick", function* (source) {
      for (const row of source) {
        if (row === null || typeof row !== "object") {
          yield row;
          continue;
        }
        const out = {};
        for (const [key, value] of Object.entries(row)) {
          if (included.has(key)) out[key] = value;
        }
        yield out;
      }
    });
  };

  /**
   * PICK BY: keeps columns whose value passes the test.
   *   pickBy(fn)                step: fn(value, key, row)
   *   pickBy(object, fn?)       value: object with the columns that pass
   * With no predicate the truthy values are kept.
   */
  const pickBy = (first, second) => {
    if (isPlainObject(first)) {
      const test = second == null ? identity : asFn(second, "pickBy");
      const out = {};
      for (const [key, value] of Object.entries(first)) {
        if (test(value, key, first)) out[key] = value;
      }
      return out;
    }

    const test = asFn(first, "pickBy");
    return step("pickBy", function* (source) {
      for (const row of source) {
        if (row === null || typeof row !== "object") {
          yield row;
          continue;
        }
        const out = {};
        for (const [key, value] of Object.entries(row)) {
          if (test(value, key, row)) out[key] = value;
        }
        yield out;
      }
    });
  };

  /**
   * DROP NULLS: removes rows with nullish values.
   *   dropNulls()             removes nullish rows.
   *   dropNulls(fn, ...)      removes a row when any selector returns nullish.
   */
  const dropNulls = (...selectors) => {
    const pickers = selectors.length
      ? selectors.map((selector) => asFn(selector, "dropNulls"))
      : [identity];

    return step("dropNulls", function* (source) {
      for (const row of source) {
        if (pickers.every((pick) => pick(row) != null)) yield row;
      }
    });
  };

  /**
   * FILL NULL: replaces nullish values.
   *   fillNull(value)         replaces nullish rows with value.
   *   fillNull({ col: v })    fills nullish top-level columns; each v may be a
   *                           literal or (row) => value.
   * Nested values are handled with derive + ??, not here.
   */
  const fillNull = (spec) => {
    if (spec === undefined) {
      throw new TypeError(
        "fillNull() expects a value or an object spec, e.g. fillNull(0) or fillNull({ score: 0 }).",
      );
    }
    if (typeof spec === "function") {
      throw new TypeError(
        "fillNull() expects a value or an object spec; use fillNull({ column: (row) => value }) for dynamic defaults.",
      );
    }

    const entries = isPlainObject(spec) ? Object.entries(spec) : null;

    return step("fillNull", function* (source) {
      for (const row of source) {
        if (entries === null) {
          yield row == null ? spec : row;
          continue;
        }

        if (!isPlainObject(row)) {
          yield row;
          continue;
        }

        const out = { ...row };
        for (const [key, value] of entries) {
          if (!hasOwn(out, key) || out[key] == null) {
            out[key] = typeof value === "function" ? value(row) : value;
          }
        }
        yield out;
      }
    });
  };

  /** TAP / PEEK: side effect for debugging; the row is unchanged. */
  const tap = (visitor) => {
    const visit = asFn(visitor, "tap");
    return step("tap", function* (source) {
      for (const row of source) {
        visit(row);
        yield row;
      }
    });
  };
  const peek = tap;

  /**
   * DEBUG: logs every row to the console and yields it unchanged.
   *   debug()                        logs with the label "sibyl"
   *   debug(label)                   logs `label` before every row
   *   debug(label, logger)           uses a custom logger (useful in tests)
   *
   * It is a step, so it works inside pipe()/apply() and as a fluent method:
   *
   *   pipe(filter((row) => row.active), debug("active"), map(toPublicRow))
   *
   * It is lazy like every step: nothing is logged until a terminal runs, and
   * it logs row by row, so it also works with infinite flows.
   */
  const debug = (label = "sibyl", logger = (...args) => console.log(...args)) => {
    const write = asFn(logger, "debug");
    return step("debug", function* (source) {
      for (const row of source) {
        write(label, row);
        yield row;
      }
    });
  };

  /** CHUNK / BATCH: arrays of at most `size` rows. */
  const chunk = (size) => {
    if (!Number.isInteger(size) || size <= 0) {
      throw new TypeError(`chunk() expects a positive integer; got ${String(size)}.`);
    }
    return step("chunk", function* (source) {
      let buffer = [];
      for (const row of source) {
        buffer.push(row);
        if (buffer.length === size) {
          yield buffer;
          buffer = [];
        }
      }
      if (buffer.length) yield buffer;
    });
  };
  const batch = chunk;

  // ---------- array / sequence steps from the "you don't need lodash" list ----------

  /** COMPACT: removes falsy rows (0, "", false, null, undefined, NaN). */
  const compact = () =>
    step("compact", function* (source) {
      for (const row of source) {
        if (row) yield row;
      }
    });

  /** REJECT: the complement of filter. */
  const reject = (predicate) => {
    const test = asFn(predicate, "reject");
    return step("reject", function* (source) {
      for (const row of source) {
        if (!test(row)) yield row;
      }
    });
  };

  /** DROP RIGHT: drops the last n rows (default 1). */
  const dropRight = (count = 1) => {
    if (!Number.isInteger(count) || count < 0) {
      throw new TypeError(`dropRight() expects a non-negative integer; got ${String(count)}.`);
    }
    return step("dropRight", function* (source) {
      if (count === 0) {
        yield* source;
        return;
      }
      const buffer = [];
      for (const row of source) {
        buffer.push(row);
        if (buffer.length > count) yield buffer.shift();
      }
    });
  };

  /** INITIAL: everything but the last n rows (alias of dropRight). */
  const initial = dropRight;

  /** TAKE RIGHT: keeps the last n rows (default 1). */
  const takeRight = (count = 1) => {
    if (!Number.isInteger(count) || count < 0) {
      throw new TypeError(`takeRight() expects a non-negative integer; got ${String(count)}.`);
    }
    return step("takeRight", function* (source) {
      if (count === 0) return;
      const buffer = [];
      for (const row of source) {
        buffer.push(row);
        if (buffer.length > count) buffer.shift();
      }
      yield* buffer;
    });
  };

  /** TAIL: all rows except the first one. */
  const tail = () =>
    step("tail", function* (source) {
      let isFirst = true;
      for (const row of source) {
        if (isFirst) {
          isFirst = false;
          continue;
        }
        yield row;
      }
    });

  /** REVERSE: yields the rows in reverse order (buffers the source). */
  const reverse = () =>
    step("reverse", function* (source) {
      yield* [...source].reverse();
    });

  /** SLICE: a portion of the rows, with Array#slice index semantics. */
  const slice = (start = 0, end = Infinity) =>
    step("slice", function* (source) {
      yield* [...source].slice(start, end);
    });

  /** FILL: replaces rows in [start, end) with a value (never mutates). */
  const fill = (value, start = 0, end) =>
    step("fill", function* (source) {
      const rows = [...source];
      rows.fill(value, start, end);
      yield* rows;
    });

  /** FLATTEN INTO: yields the rows of a value depth levels deep. */
  const flattenInto = function* (value, depth) {
    if (depth > 0 && typeof value !== "string" && isIterable(value)) {
      for (const item of value) yield* flattenInto(item, depth - 1);
    } else {
      yield value;
    }
  };

  /** FLATTEN: flattens one level by default; flatten(Infinity) is flattenDeep. */
  const flatten = (depth = 1) => {
    if (depth !== Infinity && (!Number.isInteger(depth) || depth < 0)) {
      throw new TypeError(
        `flatten() expects a non-negative integer depth or Infinity; got ${String(depth)}.`,
      );
    }
    return step("flatten", function* (source) {
      for (const row of source) yield* flattenInto(row, depth);
    });
  };

  /** FLATTEN DEEP: flattens recursively. */
  const flattenDeep = () => flatten(Infinity);

  /** WITHOUT: removes the given values (structural comparison, like set ops). */
  const without = (...values) => {
    const excluded = new Set(values.map(keyOf));
    return step("without", function* (source) {
      for (const row of source) {
        if (!excluded.has(keyOf(row))) yield row;
      }
    });
  };

  /** PULL: immutable alias of without (sibyl never mutates the source). */
  const pull = without;

  /** DIFFERENCE: left rows whose key is not in other (alias of except). */
  const difference = except;

  /** UNION BY: union of sources keeping the first row per selector key. */
  const unionBy = (selector, ...others) => {
    const pick = asFn(selector, "unionBy");
    const sources = others.map((other) => toIterable(other, "unionBy"));
    return step("unionBy", function* (source) {
      const seen = new Set();
      const all = function* () {
        yield* source;
        for (const other of sources) yield* other;
      };
      for (const row of all()) {
        const key = keyOf(pick(row));
        if (seen.has(key)) continue;
        seen.add(key);
        yield row;
      }
    });
  };

  /** UNIQ: first row per structural value (alias of distinct without selector). */
  const uniq = distinct;
  const unique = distinct;

  /** UNIQ WITH: first row per custom equality comparator (a, b) => boolean. */
  const uniqWith = (equals) => {
    const same = asFn(equals, "uniqWith");
    return step("uniqWith", function* (source) {
      const seen = [];
      for (const row of source) {
        if (seen.some((other) => same(row, other))) continue;
        seen.push(row);
        yield row;
      }
    });
  };

  /** GROUP BY: one row per group, shaped as { key, values }. */
  const groupBy = (selector) => {
    const pick = selector == null ? identity : asFn(selector, "groupBy");
    return step("groupBy", function* (source) {
      const groups = new Map();
      for (const row of source) {
        const key = pick(row);
        const id = keyOf(key);
        if (!groups.has(id)) groups.set(id, { key, values: [] });
        groups.get(id).values.push(row);
      }
      for (const group of groups.values()) yield group;
    });
  };

  /**
   * ORDER BY: multi-key sort. Each criterion is a selector (ascending) or a
   * [selector, "asc" | "desc"] pair, applied left to right.
   */
  const orderBy = (...criteria) => {
    const parts = criteria.map((criterion) => {
      if (typeof criterion === "function") {
        return { pick: criterion, sign: 1 };
      }
      if (Array.isArray(criterion) && criterion.length > 0) {
        const [selector, direction = "asc"] = criterion;
        const pick = asFn(selector, "orderBy");
        if (direction !== "asc" && direction !== "desc") {
          throw new TypeError(
            `orderBy() expects "asc" or "desc"; got ${String(direction)}.`,
          );
        }
        return { pick, sign: direction === "desc" ? -1 : 1 };
      }
      throw new TypeError(
        "orderBy() expects selectors or [selector, \"asc\"|\"desc\"] pairs.",
      );
    });

    return step("orderBy", function* (source) {
      yield* [...source].sort((left, right) => {
        for (const { pick, sign } of parts) {
          const order = compareValues(pick(left), pick(right));
          if (order !== 0) return order * sign;
        }
        return 0;
      });
    });
  };

  /** PLUCK: alias of map for a single selector (lodash name). */
  const pluck = map;

  /** SELECT *, expr: derive(spec) -> step. */
  const derive = (spec) => {
    const produce =
      typeof spec === "function" ? asFn(spec, "derive") : asObjectOfFns(spec, "derive");
    return step("derive", function* (source) {
      for (const row of source) {
        yield { ...row, ...produce(row) };
      }
    });
  };

  /** SELECT: project(...specs) -> step. */
  const project = (...specs) => {
    const parts = specs.map((spec) => {
      if (typeof spec === "function") {
        const produce = asFn(spec, "project");
        return (row, out) => Object.assign(out, produce(row));
      }
      if (spec !== null && typeof spec === "object") {
        const entries = Object.entries(spec).map(([alias, fn]) => [
          alias,
          asFn(fn, "project"),
        ]);
        return (row, out) => {
          for (const [alias, fn] of entries) out[alias] = fn(row);
        };
      }
      throw new TypeError(
        `project() only accepts functions or { alias: fn } objects; got ${typeof spec}. ` +
          `String paths are not translated.`,
      );
    });

    return step("project", function* (source) {
      for (const row of source) {
        const out = {};
        for (const part of parts) part(row, out);
        yield out;
      }
    });
  };

  const select = project; // alias

  /** GROUP BY + aggregates: group(keyFn, aggs) -> step. */
  const group = (keyFn, aggs) => {
    const keyOf = asFn(keyFn, "group");
    const aggregateRows =
      typeof aggs === "function" ? asFn(aggs, "group") : asObjectOfFns(aggs, "group");

    return step("group", function* (source) {
      const groups = new Map();
      for (const row of source) {
        const key = keyOf(row);
        const id = JSON.stringify(key);
        if (!groups.has(id)) groups.set(id, { key, rows: [] });
        groups.get(id).rows.push(row);
      }
      for (const { key, rows } of groups.values()) {
        yield { ...key, ...aggregateRows(rows) };
      }
    });
  };

  const aggregate = group; // alias

  // ---------- joins ----------

  const JOIN_KINDS = new Set([
    "inner",
    "left",
    "right",
    "full",
    "cross",
    "semi",
    "anti",
  ]);

  const mergeRows = (left, right) => {
    const leftObject = left !== null && typeof left === "object";
    const rightObject = right !== null && typeof right === "object";
    if (leftObject && rightObject) return { ...left, ...right };
    if (rightObject) return { ...right };
    if (leftObject) return { ...left };
    return right;
  };

  const cloneRow = (row) =>
    row !== null && typeof row === "object" ? { ...row } : row;

  const joinByPredicate = function* (source, right, matches, kind) {
    const matchedRight = new Set();

    for (const left of source) {
      let matched = false;

      for (const rightRow of right) {
        if (!matches(left, rightRow)) continue;
        matched = true;
        matchedRight.add(rightRow);
        if (kind === "semi" || kind === "anti") break;
        yield mergeRows(left, rightRow);
      }

      if (kind === "semi") {
        if (matched) yield left;
      } else if (kind === "anti") {
        if (!matched) yield cloneRow(left);
      } else if (!matched && (kind === "left" || kind === "full")) {
        yield cloneRow(left);
      }
    }

    if (kind === "right" || kind === "full") {
      for (const rightRow of right) {
        if (!matchedRight.has(rightRow)) yield cloneRow(rightRow);
      }
    }
  };

  const joinByKeys = function* (source, right, leftKey, rightKey, kind) {
    const index = new Map();
    for (const rightRow of right) {
      const key = keyOf(rightKey(rightRow));
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(rightRow);
    }

    const matchedRight = new Set();

    for (const left of source) {
      const matches = index.get(keyOf(leftKey(left)));

      if (matches && matches.length) {
        if (kind === "semi") {
          yield left;
          continue;
        }
        if (kind === "anti") continue;
        for (const rightRow of matches) {
          matchedRight.add(rightRow);
          yield mergeRows(left, rightRow);
        }
      } else if (kind === "left" || kind === "full" || kind === "anti") {
        yield cloneRow(left);
      }
    }

    if (kind === "right" || kind === "full") {
      for (const rightRow of right) {
        if (!matchedRight.has(rightRow)) yield cloneRow(rightRow);
      }
    }
  };

  const joinCross = function* (source, right) {
    for (const left of source) {
      for (const rightRow of right) yield mergeRows(left, rightRow);
    }
  };

  /**
   * JOIN.
   *   join(other, predicate, kind)             nested-loop predicate join
   *   join(other, { left, right }, kind)       hash join by key functions
   *   join(other, null, "cross")               cartesian product
   *
   * kind: inner | left | right | full | cross | semi | anti.
   * The object form is O(n+m) average and accepts composite keys (arrays or
   * objects returned by the key functions).
   */
  const join = (other, on, kind = "inner") => {
    if (!JOIN_KINDS.has(kind)) {
      throw new TypeError(`join(): unknown kind "${String(kind)}"`);
    }

    const rightSource = toIterable(other, "join");

    if (kind === "cross") {
      return step("join", function* (source) {
        const right = [...rightSource];
        yield* joinCross(source, right);
      });
    }

    if (on !== null && typeof on === "object") {
      if (typeof on.left !== "function" || typeof on.right !== "function") {
        throw new TypeError(
          "join() object form expects { left: fn, right: fn } key functions.",
        );
      }
      const leftKey = on.left;
      const rightKey = on.right;
      return step("join", function* (source) {
        const right = [...rightSource];
        yield* joinByKeys(source, right, leftKey, rightKey, kind);
      });
    }

    const matches = asFn(on, "join");
    return step("join", function* (source) {
      const right = [...rightSource];
      yield* joinByPredicate(source, right, matches, kind);
    });
  };

  /** Hash join by key functions: joinBy(other, leftKey, rightKey, kind). */
  const joinBy = (other, leftKey, rightKey, kind = "inner") =>
    join(other, { left: leftKey, right: rightKey }, kind);

  /** Cartesian product: crossJoin(other) -> step. */
  const crossJoin = (other) => join(other, null, "cross");

  /** ORDER BY comparator: sort(compare) -> step. */
  const sort = (compare) => {
    const compareRows = asFn(compare, "sort");
    return step("sort", function* (source) {
      yield* [...source].sort(compareRows);
    });
  };

  /** ORDER BY selector: sortBy(selector, direction) -> step. */
  const sortBy = (selector, direction = "asc") => {
    const pick = asFn(selector, "sortBy");
    const sign = direction === "desc" ? -1 : 1;
    return step("sortBy", function* (source) {
      yield* [...source].sort((a, b) => compareValues(pick(a), pick(b)) * sign);
    });
  };

  /** LIMIT: take(n) -> step. */
  const take = (limit) =>
    step("take", function* (source) {
      if (limit <= 0) return;
      let seen = 0;
      for (const row of source) {
        yield row;
        if (++seen >= limit) return;
      }
    });

  /** OFFSET: skip(n) -> step. */
  const skip = (offset) =>
    step("skip", function* (source) {
      let index = 0;
      for (const row of source) {
        if (index++ >= offset) yield row;
      }
    });

  const drop = skip; // alias (native iterator-helper name)

  /** PIVOT: pivot(keyFn, columnFn, valueFn, agg) -> step. */
  const pivot = (keyFn, columnFn, valueFn, agg = "sum") => {
    const keyOf = asFn(keyFn, "pivot");
    const columnOf = asFn(columnFn, "pivot");
    const valueOf = asFn(valueFn, "pivot");

    if (typeof agg !== "function") {
      if (typeof agg !== "string" || !(agg in AGGS)) {
        throw new TypeError(`pivot(): unknown aggregation "${String(agg)}"`);
      }
    }
    const aggregateRows =
      typeof agg === "function" ? agg : (rows) => AGGS[agg](rows, valueOf);

    return step("pivot", function* (source) {
      const columns = new Set();
      const groups = new Map();
      for (const row of source) {
        const key = keyOf(row);
        const id = JSON.stringify(key);
        const column = String(columnOf(row));
        columns.add(column);
        if (!groups.has(id)) groups.set(id, { key, cells: new Map() });
        const cells = groups.get(id).cells;
        if (!cells.has(column)) cells.set(column, []);
        cells.get(column).push(row);
      }
      for (const { key, cells } of groups.values()) {
        const out = { ...key };
        for (const column of columns) {
          out[column] = cells.has(column) ? aggregateRows(cells.get(column)) : null;
        }
        yield out;
      }
    });
  };

  /** tee(n) -> (input) => Flow[]: branches sharing one read of the source. */
  const tee = (n = 2) => (input) => {
    const iterator = toIterable(input, "tee")[Symbol.iterator]();
    const buffer = [];
    let done = false;

    const branch = () =>
      new Flow(
        lazy(function* () {
          let index = 0;
          while (true) {
            if (index < buffer.length) {
              yield buffer[index++];
              continue;
            }
            if (done) return;
            const next = iterator.next();
            if (next.done) {
              done = true;
              return;
            }
            buffer.push(next.value);
          }
        }),
      );

    return Array.from({ length: n }, branch);
  };

  /**
   * pipe(...steps) -> (input) => Flow. Applies generated functions left to
   * right. Each step receives a Flow (or any iterable) and returns a Flow or
   * any iterable. No code is translated, compiled or interpreted.
   */
  const pipe = (...steps) => (input) => {
    let out = input instanceof Flow ? input : new Flow(input);
    for (const step of steps) {
      const applyStep = asFn(step, "pipe");
      const next = applyStep(out);
      out = next instanceof Flow ? next : new Flow(next);
    }
    return out;
  };

  const apply = pipe; // explicit alias: apply(generatedFn, ...)(input)

  // ---------- terminal functions ----------

  const toArray = (input) => [...toIterable(input, "toArray")];

  /** reduce(reducer, initial) -> (input) => value. */
  const reduce = (reducer, initial) => {
    const step = asFn(reducer, "reduce");
    return (input) => {
      let accumulator = initial;
      for (const row of toIterable(input, "reduce")) {
        accumulator = step(accumulator, row);
      }
      return accumulator;
    };
  };

  /** forEach(visitor) -> (input) => undefined. */
  const forEach = (visitor) => {
    const visit = asFn(visitor, "forEach");
    return (input) => {
      for (const row of toIterable(input, "forEach")) visit(row);
    };
  };
  const each = forEach; // underscore alias

  /** reduceRight(reducer, initial) -> (input) => value. */
  const reduceRight = (reducer, initial) => {
    const stepReducer = asFn(reducer, "reduceRight");
    return (input) => {
      const rows = [...toIterable(input, "reduceRight")];
      let accumulator = initial;
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        accumulator = stepReducer(accumulator, rows[index]);
      }
      return accumulator;
    };
  };

  /** FIND: first row that passes the test (undefined when none). */
  const find = (input, predicate) => {
    const test = predicate == null ? null : asFn(predicate, "find");
    for (const row of toIterable(input, "find")) {
      if (test === null || test(row)) return row;
    }
    return undefined;
  };

  /** FIND INDEX: index of the first row that passes the test, or -1. */
  const findIndex = (input, predicate) => {
    const test = predicate == null ? null : asFn(predicate, "findIndex");
    let index = 0;
    for (const row of toIterable(input, "findIndex")) {
      if (test === null || test(row)) return index;
      index += 1;
    }
    return -1;
  };

  /** INDEX OF: first index whose selected key equals value, or -1. */
  const indexOf = (input, value, selector) => {
    if (typeof input === "string" && selector == null) {
      return input.indexOf(String(value));
    }
    const pick = selector == null ? identity : asFn(selector, "indexOf");
    const target = keyOf(value);
    let index = 0;
    for (const row of toIterable(input, "indexOf")) {
      if (keyOf(pick(row)) === target) return index;
      index += 1;
    }
    return -1;
  };

  /** LAST INDEX OF: last index whose selected key equals value, or -1. */
  const lastIndexOf = (input, value, selector) => {
    if (typeof input === "string" && selector == null) {
      return input.lastIndexOf(String(value));
    }
    const pick = selector == null ? identity : asFn(selector, "lastIndexOf");
    const target = keyOf(value);
    let found = -1;
    let index = 0;
    for (const row of toIterable(input, "lastIndexOf")) {
      if (keyOf(pick(row)) === target) found = index;
      index += 1;
    }
    return found;
  };

  /** INCLUDES: true when any selected key equals value (substring for strings). */
  const includes = (input, value, selector) => {
    if (typeof input === "string" && selector == null) {
      return input.includes(String(value));
    }
    return indexOf(input, value, selector) !== -1;
  };

  /** EVERY: true when all rows pass the test (empty -> true). */
  const every = (input, predicate) => {
    const test = predicate == null ? identity : asFn(predicate, "every");
    for (const row of toIterable(input, "every")) {
      if (!test(row)) return false;
    }
    return true;
  };

  /** SOME: true when at least one row passes the test (empty -> false). */
  const some = (input, predicate) => {
    const test = predicate == null ? identity : asFn(predicate, "some");
    for (const row of toIterable(input, "some")) {
      if (test(row)) return true;
    }
    return false;
  };

  /** SIZE: number of rows, characters or own keys, depending on the value. */
  const size = (input) => {
    if (input == null) return 0;
    if (typeof input === "string" || Array.isArray(input)) return input.length;
    if (input instanceof Map || input instanceof Set) return input.size;
    if (isIterable(input)) return count(input);
    if (typeof input === "object") return Object.keys(input).length;
    return 0;
  };

  /** SAMPLE: a random row (undefined when empty). */
  const sample = (input) => {
    const rows = [...toIterable(input, "sample")];
    return rows.length ? rows[Math.floor(Math.random() * rows.length)] : undefined;
  };

  /** MIN BY / MAX BY: the row with the smallest / largest selected value. */
  const minBy = (input, selector) => {
    const pick = selector == null ? identity : asFn(selector, "minBy");
    let result;
    let best;
    let found = false;
    for (const row of toIterable(input, "minBy")) {
      const value = pick(row);
      if (value == null) continue;
      if (!found || value < best) {
        found = true;
        result = row;
        best = value;
      }
    }
    return result;
  };

  const maxBy = (input, selector) => {
    const pick = selector == null ? identity : asFn(selector, "maxBy");
    let result;
    let best;
    let found = false;
    for (const row of toIterable(input, "maxBy")) {
      const value = pick(row);
      if (value == null) continue;
      if (!found || value > best) {
        found = true;
        result = row;
        best = value;
      }
    }
    return result;
  };

  /** HEAD: alias of first (dual terminal/aggregate). */
  const head = first;

  /** KEY BY: object keyed by selector (last row wins on duplicate keys). */
  const keyBy = (input, selector) => {
    const pick = selector == null ? identity : asFn(selector, "keyBy");
    const out = {};
    for (const row of toIterable(input, "keyBy")) out[String(pick(row))] = row;
    return out;
  };

  /** TO OBJECT: object keyed by keyFn with values produced by valueFn. */
  const toObject = (input, keyFn, valueFn = identity) => {
    const pickKey = asFn(keyFn, "toObject");
    const pickValue = valueFn == null ? identity : asFn(valueFn, "toObject");
    const out = {};
    for (const row of toIterable(input, "toObject")) {
      out[String(pickKey(row))] = pickValue(row);
    }
    return out;
  };

  // ---------- entry points and global namespace ----------

  const from = (iterable) => new Flow(iterable);
  const sibyl = from;

  const api = {
    version: "3.4.0",
    Flow,
    from,
    sibyl,
    // function factories
    filter,
    map,
    pluck,
    flatMap,
    unnest,
    explode,
    takeWhile,
    skipWhile,
    distinct,
    uniq,
    unique,
    uniqWith,
    compact,
    reject,
    union,
    concat,
    unionBy,
    intersect,
    except,
    difference,
    without,
    pull,
    tap,
    peek,
    debug,
    chunk,
    batch,
    dropRight,
    initial,
    takeRight,
    tail,
    reverse,
    slice,
    fill,
    flatten,
    flattenDeep,
    rename,
    pick,
    pickBy,
    omit,
    dropNulls,
    fillNull,
    derive,
    project,
    select,
    group,
    aggregate,
    groupBy,
    join,
    joinBy,
    crossJoin,
    sort,
    sortBy,
    orderBy,
    take,
    skip,
    drop,
    pivot,
    tee,
    pipe,
    apply,
    // terminals and dual terminal/aggregate first/last
    toArray,
    first,
    head,
    last,
    count,
    find,
    findIndex,
    indexOf,
    lastIndexOf,
    includes,
    every,
    some,
    size,
    sample,
    minBy,
    maxBy,
    keyBy,
    toObject,
    reduce,
    reduceRight,
    forEach,
    each,
    // aggregations
    sum,
    avg,
    min,
    max,
    countDistinct,
    median,
    percentile,
    stddev,
    collect,
    stringAgg,
    coalesce,
    // native value utilities
    isArray,
    isArrayBuffer,
    isDate,
    isFunction,
    isString,
    isPlainObject,
    isFinite,
    isInteger,
    isNaN,
    isNil,
    isNull,
    isUndefined,
    castArray,
    cloneDeep,
    isEmpty,
    gt,
    gte,
    keys,
    values,
    toPairs,
    fromPairs,
    invert,
    mapKeys,
    assign,
    extend,
    defaults,
    has,
    capitalize,
    lowerFirst,
    upperFirst,
    toLower,
    toUpper,
    trim,
    padStart,
    padEnd,
    repeat,
    replace,
    split,
    startsWith,
    endsWith,
    clamp,
    inRange,
    random,
    range,
    times,
    after,
    partial,
    bind,
    debounce,
    throttle,
  };

  // `sibyl` / `from` are callable and also namespaces:
  //   sibyl(rows).filter(...)     sibyl.filter(...)(rows)
  Object.assign(from, api);

  const Sibyl = Object.freeze(api);
  global.Sibyl = Sibyl;
  global.sibyl = from;
  global.from = from;

  // Console convenience: expose leaf functions only when they do not collide
  // with an existing global. Step factories remain under Sibyl/sibyl/from to
  // avoid clobbering names such as map or filter.
  for (const [name, value] of Object.entries({
    Flow,
    count,
    sum,
    avg,
    min,
    max,
    countDistinct,
    median,
    percentile,
    stddev,
    collect,
    stringAgg,
    first,
    last,
    minBy,
    maxBy,
    coalesce,
  })) {
    if (global[name] === undefined) global[name] = value;
  }

  if (typeof module === "object" && module && module.exports) {
    module.exports = Sibyl;
  }
})(globalThis);
