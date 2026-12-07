# Sibyl examples

These examples explore the whole API. They are also covered by
`sibyl.test.js` (category `Tests from code samples`). All examples are plain
JavaScript: there is no query language, parser or interpreter.

The examples use these rows:

```js
const employees = [
  { id: 1, name: "Ana", department: "Sales", salary: 3200, active: true, manager: null },
  { id: 2, name: "Luis", department: "IT", salary: 4100, active: false, manager: 1 },
  { id: 3, name: "Marta", department: "Sales", salary: 2800, active: true, manager: 1 },
  { id: 4, name: "Pep", department: "IT", salary: 4600, active: true, manager: 2 },
];

const departments = [
  { id: "Sales", name: "Sales", budget: 9000 },
  { id: "IT", name: "Information Technology", budget: 12000 },
];

const sales = [
  { id: 1, employee_id: 1, quarter: "Q1", amount: 120 },
  { id: 2, employee_id: 3, quarter: "Q1", amount: 80 },
  { id: 3, employee_id: 1, quarter: "Q2", amount: 200 },
];
```

## 1. Entry points and fluent pipeline

```js
const active = sibyl(employees).filter((row) => row.active);
const names = active.map((row) => row.name).toArray();
// ["Ana", "Marta", "Pep"]

const same = from(employees).filter((row) => row.active).toArray();
const also = Sibyl.from(employees).filter((row) => row.active).toArray();
const flow = Sibyl.Flow.from(employees);
```

Every step returns a new `Flow`; the original array is untouched.

## 2. Factories, pipe, apply and use

```js
const onlyActive = Sibyl.filter((row) => row.active);
const topTwo = Sibyl.take(2);

const a = onlyActive(sibyl(employees)).toArray();
const b = Sibyl.pipe(onlyActive, topTwo)(employees).toArray();
const c = Sibyl.apply(onlyActive, topTwo)(employees).toArray();
const d = sibyl(employees).use(onlyActive).take(2).toArray();
```

A factory can be stored and reused with different sources:

```js
const bySalary = Sibyl.sortBy((row) => row.salary, "desc");
bySalary(employees).toArray();
bySalary([...employees].reverse()).toArray();
```

## 3. Rows and sequences

```js
sibyl(employees).filter((row) => row.active).toArray();
sibyl(employees).map((row) => ({ id: row.id, doubled: row.salary * 2 })).toArray();
sibyl(employees).pluck((row) => row.name).toArray();
sibyl(employees).flatMap((row) => [row.name, row.department]).toArray();
sibyl(employees).unnest((row) => [row.name]).toArray();
sibyl(employees).explode((row) => [row.name]).toArray();

const sorted = sibyl(employees).sortBy((row) => row.salary);
sorted.takeWhile((row) => row.salary < 3500).toArray();
sorted.skipWhile((row) => row.salary < 3500).toArray();

sibyl(employees).distinct((row) => row.department).toArray();
sibyl(employees).uniq((row) => row.department).toArray();
sibyl(employees).unique((row) => row.department).toArray();
sibyl(employees).uniqWith((a, b) => a.department === b.department).toArray();

sibyl([0, 1, false, "", null, "x"]).compact().toArray(); // [1, "x"]
sibyl(employees).reject((row) => row.active).toArray();

sibyl(employees).tail().toArray();
sibyl(employees).reverse().toArray();
sibyl(employees).slice(1, 3).toArray();
sibyl(employees).chunk(2).toArray();  // [[row1,row2], [row3,row4]]
sibyl(employees).batch(3).toArray();
sibyl([[1, 2], [3]]).flatten().toArray();       // [1, 2, 3]
sibyl([[1, [2]], [[3]]]).flattenDeep().toArray(); // [1, 2, 3]
sibyl(["a", "b", "c"]).fill("x", 1, 2).toArray(); // ["a", "x", "c"]
```

## 4. Sets and windows

```js
const firstTwo = employees.slice(0, 2);
const nextTwo = employees.slice(2, 4);

sibyl(firstTwo).union(nextTwo).toArray();
sibyl(firstTwo).concat(nextTwo).toArray();
sibyl(firstTwo).unionBy((row) => row.id, nextTwo).toArray();
sibyl(employees).intersect([1, 3], (row) => row.id).toArray();
sibyl(employees).except([1, 3], (row) => row.id).toArray();
sibyl(employees).difference([1, 3], (row) => row.id).toArray();
sibyl([1, 2, 3, 4]).without(2, 4).toArray(); // [1, 3]
sibyl([1, 2, 3, 4]).pull(2, 4).toArray();

sibyl(employees).dropRight(1).toArray();
sibyl(employees).initial(1).toArray();
sibyl(employees).takeRight(2).toArray();
sibyl(employees).take(2).toArray();
sibyl(employees).skip(2).toArray();
sibyl(employees).drop(2).toArray();
```

## 5. Columns and nulls

```js
sibyl(employees).rename({ name: "full_name", salary: "pay" }).toArray();
sibyl(employees).rename((key) => `col_${key}`).toArray();

sibyl(employees).pick("id", "name").toArray();
sibyl(employees).omit("manager").toArray();
sibyl(employees).pickBy((value) => value != null).toArray();

// Object form (not a step)
Sibyl.pick(employees[0], "id", "name");       // { id: 1, name: "Ana" }
Sibyl.omit(employees[0], "manager");          // { id, name, department, salary, active }
Sibyl.pickBy(employees[0], (value) => value != null);

sibyl(employees).derive({ doubled: (row) => row.salary * 2 }).toArray();
sibyl(employees).project({ id: (row) => row.id, who: (row) => row.name }).toArray();
sibyl(employees).select({ id: (row) => row.id }).toArray();

sibyl([{ a: 1, b: null }, { a: null, b: 2 }]).dropNulls((row) => row.a).toArray();
sibyl([{ a: 1, b: null }]).fillNull({ b: 0 }).toArray(); // [{ a: 1, b: 0 }]
sibyl([null, "x"]).fillNull("v").toArray();             // ["v", "x"]
```

## 6. Grouping, aggregations, ordering and pivot

```js
const grouped = sibyl(employees).group(
  (row) => ({ department: row.department }),
  {
    people: (rows) => Sibyl.count(rows),
    payroll: (rows) => Sibyl.sum(rows, (row) => row.salary),
    average: (rows) => Sibyl.avg(rows, (row) => row.salary),
    minimum: (rows) => Sibyl.min(rows, (row) => row.salary),
    maximum: (rows) => Sibyl.max(rows, (row) => row.salary),
    distinct: (rows) => Sibyl.countDistinct(rows, (row) => row.name),
    median: (rows) => Sibyl.median(rows, (row) => row.salary),
    p90: (rows) => Sibyl.percentile(rows, 90, (row) => row.salary),
    deviation: (rows) => Sibyl.stddev(rows, (row) => row.salary),
    first: (rows) => Sibyl.first(rows, (row) => row.salary),
    last: (rows) => Sibyl.last(rows, (row) => row.salary),
    names: (rows) => Sibyl.collect(rows, (row) => row.name),
    list: (rows) => Sibyl.stringAgg(rows, (row) => row.name, " · "),
  },
).toArray();

sibyl(employees).groupBy((row) => row.department).toArray();
// [{ key: "Sales", values: [...] }, { key: "IT", values: [...] }]

sibyl(employees).aggregate(
  (row) => ({ department: row.department }),
  { people: Sibyl.count },
).toArray();

sibyl(employees).sort((a, b) => a.salary - b.salary).toArray();
sibyl(employees).sortBy((row) => row.salary, "desc").toArray();
sibyl(employees).orderBy(
  [(row) => row.department, "asc"],
  [(row) => row.salary, "desc"],
).toArray();

const pivot = sibyl(sales).pivot(
  (row) => ({ quarter: row.quarter }),
  (row) => String(row.employee_id),
  (row) => row.amount,
  "sum",
).toArray();
// [{ quarter: "Q1", "1": 120, "3": 80 }, { quarter: "Q2", "1": 200, "3": null }]

const pivotFn = sibyl(sales).pivot(
  (row) => ({ quarter: row.quarter }),
  (row) => String(row.employee_id),
  (row) => row.amount,
  (rows) => Sibyl.sum(rows, (row) => row.amount),
).toArray();
```

Named pivot aggregations: `sum`, `count`, `avg`, `min`, `max`,
`countDistinct`, `median`, `stddev`, `first`, `last`, `collect`, `stringAgg`.

## 7. Joins, tee and self-joins

```js
// Predicate join (nested loop)
sibyl(employees).join(
  departments,
  (employee, department) => employee.department === department.id,
  "inner",
).toArray();

// Hash join with key functions
sibyl(employees).join(
  departments,
  { left: (row) => row.department, right: (row) => row.id },
  "left",
).toArray();

sibyl(employees).joinBy(
  departments,
  (row) => row.department,
  (row) => row.id,
  "inner",
).toArray();

sibyl(employees).crossJoin(departments).toArray();

// All kinds
["inner", "left", "right", "full", "semi", "anti"].forEach((kind) => {
  sibyl(employees).join(departments, (a, b) => a.department === b.id, kind).toArray();
});

// tee: two branches sharing one read
const [left, right] = sibyl(sales).tee(2);
const total = left.reduce((sum, row) => sum + row.amount, 0);
const count = right.count();

// Self-join with tee: managers and their reports
const [managers, reports] = sibyl(employees).tee(2);
const named = managers.map((row) => ({ ...row, key: row.id }));
const withManager = named.joinBy(
  reports,
  (row) => row.id,
  (row) => row.manager,
  "inner",
);
```

## 8. Terminals

```js
sibyl(employees).toArray();
sibyl(employees).first();              // row
sibyl(employees).head();               // alias
sibyl(employees).last();               // row
sibyl(employees).count();
sibyl(employees).find((row) => row.active);
sibyl(employees).findIndex((row) => row.active);
sibyl(employees).indexOf(2, (row) => row.id);
sibyl(employees).lastIndexOf(2, (row) => row.id);
sibyl(employees).includes(2, (row) => row.id);
sibyl(employees).every((row) => row.salary > 0);
sibyl(employees).some((row) => row.active);
sibyl(employees).size();
sibyl(employees).sample();             // random row
sibyl(employees).minBy((row) => row.salary);
sibyl(employees).maxBy((row) => row.salary);
sibyl(employees).keyBy((row) => row.id);
sibyl(employees).toObject((row) => row.id, (row) => row.name);
sibyl([1, 2, 3]).reduce((sum, value) => sum + value, 0);
sibyl([1, 2, 3]).reduceRight((sum, value) => sum + value, 0);

let visited = 0;
sibyl(employees).forEach(() => { visited += 1; });
sibyl(employees).each(() => { visited += 1; });

// first/last as aggregates when the first argument is rows
Sibyl.first(employees, (row) => row.name);
Sibyl.last(employees, (row) => row.name);
```

## 9. Debug

`debug(label?, logger?)` logs each row and passes it through unchanged. It is a
step, so it works in `pipe`, `apply` and the fluent interface.

```js
const result = Sibyl.pipe(
  Sibyl.filter((row) => row.active),
  Sibyl.debug("active"),
  Sibyl.map((row) => row.name),
)(employees).toArray();

// Custom logger (useful in tests)
const lines = [];
sibyl(employees)
  .debug("employees", (...args) => lines.push(args))
  .take(2)
  .toArray();
// lines === [["employees", row1], ["employees", row2]]
```

`debug` is lazy and logs row by row, so it also works with infinite iterables.

## 10. Utils

```js
Sibyl.isArray([]);
Sibyl.isArrayBuffer(new ArrayBuffer(8));
Sibyl.isDate(new Date());
Sibyl.isFunction(() => {});
Sibyl.isString("x");
Sibyl.isPlainObject({});
Sibyl.isFinite(1);
Sibyl.isInteger(1);
Sibyl.isNaN(NaN);
Sibyl.isNil(null);
Sibyl.isNull(null);
Sibyl.isUndefined(undefined);

Sibyl.castArray(1);              // [1]
Sibyl.castArray([1, 2]);         // [1, 2]
Sibyl.cloneDeep({ a: { b: 1 } });
Sibyl.isEmpty([]);               // true
Sibyl.gt(2, 1);                  // true
Sibyl.gte(2, 2);                 // true
Sibyl.coalesce(null, undefined, 0); // 0

Sibyl.keys({ a: 1 });
Sibyl.values({ a: 1 });
Sibyl.toPairs({ a: 1 });
Sibyl.fromPairs([["a", 1]]);
Sibyl.invert({ a: "b" });
Sibyl.mapKeys({ a: 1 }, (value, key) => key.toUpperCase());
Sibyl.assign({ a: 1 }, { b: 2 });
Sibyl.extend({ a: 1 }, { b: 2 });
Sibyl.defaults({ a: undefined }, { a: 1, b: 2 });
Sibyl.has({ a: 1 }, "a");

Sibyl.capitalize("hola mundo");
Sibyl.lowerFirst("Hola");
Sibyl.upperFirst("hola");
Sibyl.toLower("HOLA");
Sibyl.toUpper("hola");
Sibyl.trim("  x  ");
Sibyl.padStart("7", 3, "0");
Sibyl.padEnd("7", 3, "0");
Sibyl.repeat("ab", 2);
Sibyl.replace("a-b", "-", "+");
Sibyl.split("a,b", ",");
Sibyl.startsWith("hello", "he");
Sibyl.endsWith("hello", "lo");

Sibyl.clamp(15, 0, 10);          // 10
Sibyl.inRange(5, 0, 10);         // true
Sibyl.random(1, 1);              // 1
Sibyl.range(0, 5);               // [0,1,2,3,4]
Sibyl.times(3, (index) => index * 2); // [0,2,4]

const afterTwo = Sibyl.after(2, () => "ok");
afterTwo(); afterTwo();          // "ok"

const add = (a, b, c) => a + b + c;
Sibyl.partial(add, 1)(2, 3);     // 6
Sibyl.bind(add, null, 1)(2, 3);  // 6

const debounced = Sibyl.debounce(() => 1, 10);
debounced.cancel();
const throttled = Sibyl.throttle(() => 1, 10);
throttled.cancel();
```

## 11. Laziness, immutability, iterables and errors

```js
let visited = 0;
const lazy = sibyl(employees).tap(() => { visited += 1; });
visited;                    // 0
lazy.take(1).toArray();
visited;                    // 1

const source = [{ n: 1 }];
const before = JSON.stringify(source);
sibyl(source).map((row) => ({ n: row.n + 1 })).toArray();
JSON.stringify(source) === before; // true

function* naturals() {
  let value = 0;
  while (true) yield { n: value++ };
}
sibyl(naturals()).take(3).toArray(); // [{ n: 0 }, { n: 1 }, { n: 2 }]

sibyl(new Set([1, 2])).toArray();
sibyl(new Map([["a", 1]])).toArray();
sibyl(function* () { yield 1; yield 2; }()).toArray();

// Documented errors
try { Sibyl.filter("name"); } catch (error) { error instanceof TypeError; }
try { Sibyl.chunk(0); } catch (error) { error instanceof TypeError; }
try { Sibyl.orderBy([[() => 1, "up"]]); } catch (error) { error instanceof TypeError; }
try { Sibyl.join([], null, "bad"); } catch (error) { error instanceof TypeError; }
try { Sibyl.pivot(() => ({}), () => "", () => 1, "nope"); } catch (error) { error instanceof TypeError; }
try { Sibyl.fillNull(() => 0); } catch (error) { error instanceof TypeError; }
```

## 12. A complete query

```js
const topCustomer = Sibyl.pipe(
  Sibyl.filter((row) => row.status === "completed"),
  Sibyl.groupBy((row) => row.customer_id),
  Sibyl.map((group) => ({
    customer_id: group.key,
    orders: group.values.length,
    total: Sibyl.sum(group.values, (row) => row.amount),
  })),
  Sibyl.orderBy([(row) => row.total, "desc"]),
  Sibyl.take(1),
)(sales).first();
```

The same pipeline can be written with the fluent interface, with saved
factories, or with `Sibyl.pipe`; all three styles are equivalent.
