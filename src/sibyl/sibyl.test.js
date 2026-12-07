// SIBYL - test suite for the classic script.
//
// No imports: load sibyl.js and this file with <script> tags and call
// runSibylTests().
//
// The harness only calls functions: no eval, no new Function, no compilation
// and no interpretation of test code.

(function (global) {
  "use strict";

  const Sibyl = global.Sibyl;

  if (!Sibyl || typeof Sibyl.from !== "function") {
    throw new Error("sibyl.test.js must be loaded after sibyl.js");
  }

  const { Flow, avg, coalesce, count, from, max, min, sibyl, sum } = Sibyl;

  const tests = [];
  const CORE_CATEGORY = "Core";
  const CODE_SAMPLES_CATEGORY = "Tests from code samples";

  const test = (name, fn) => tests.push({ name, fn, category: CORE_CATEGORY });
  const codeSampleTest = (name, fn) => tests.push({ name, fn, category: CODE_SAMPLES_CATEGORY });

  const describe = (value) => {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  };

  const assert = {
    equal(actual, expected, message = "Expected values to be strictly equal") {
      if (!Object.is(actual, expected)) {
        throw new Error(
          `${message}\nExpected: ${describe(expected)}\nActual: ${describe(actual)}`,
        );
      }
    },
    deepEqual(actual, expected, message = "Expected values to be deeply equal") {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(
          `${message}\nExpected: ${describe(expected)}\nActual: ${describe(actual)}`,
        );
      }
    },
  };

  /** Asserts that the given function throws a native TypeError. */
  const expectTypeError = (fn) => {
    let thrown;

    try {
      fn();
    } catch (error) {
      thrown = error;
    }

    assert.equal(thrown instanceof TypeError, true);
  };

// ======================================================================
// coalesce(): explicit nullish coalescing (grammar: ??)
// ======================================================================

test("When_FirstValueIsDefined_Expect_ItToBeReturned", () => {
  assert.equal(coalesce(5, 6), 5);
});

test("When_EarlierValuesAreNullish_Expect_FirstDefinedValue", () => {
  assert.equal(coalesce(null, undefined, "fallback"), "fallback");
});

test("When_DefinedValueIsFalsy_Expect_ItToBeKept", () => {
  assert.equal(coalesce(null, undefined, 0), 0);
  assert.equal(coalesce(null, false), false);
  assert.equal(coalesce(undefined, ""), "");
});

test("When_EveryValueIsNullish_Expect_Null", () => {
  assert.equal(coalesce(null, undefined), null);
});

test("When_NoValuesAreProvided_Expect_Null", () => {
  assert.equal(coalesce(), null);
});

// ======================================================================
// Aggregation helpers: count, sum, avg, min, max
// ======================================================================

test("When_CountReceivesRows_Expect_RowCount", () => {
  assert.equal(count([1, 2, 3]), 3);
});

test("When_CountReceivesNoRows_Expect_Zero", () => {
  assert.equal(count([]), 0);
});

test("When_SumReceivesFieldAccessor_Expect_FieldTotal", () => {
  assert.equal(sum([{ amount: 1 }, { amount: 2 }, { amount: 3 }], (row) => row.amount), 6);
});

test("When_SumReceivesAccessorFunction_Expect_ComputedTotal", () => {
  assert.equal(sum([{ amount: 1 }, { amount: 2 }], (row) => row.amount * 2), 6);
});

test("When_SumReceivesNoAccessor_Expect_RowsAreNumbers", () => {
  assert.equal(sum([1, 2, 3]), 6);
});

test("When_SumFindsNullishOrMissingValues_Expect_TheyAreIgnored", () => {
  assert.equal(sum([{ amount: 1 }, {}, { amount: null }, { amount: 4 }], (row) => row.amount), 5);
});

test("When_SumReceivesNoRows_Expect_Zero", () => {
  assert.equal(sum([]), 0);
});

test("When_AvgReceivesFieldAccessor_Expect_MeanOfPresentValues", () => {
  assert.equal(avg([{ amount: 2 }, { amount: 4 }, { amount: 6 }], (row) => row.amount), 4);
});

test("When_AvgFindsNullishValues_Expect_TheyAreIgnored", () => {
  assert.equal(avg([{ amount: 2 }, { amount: null }, { amount: 4 }], (row) => row.amount), 3);
});

test("When_AvgReceivesAccessorFunction_Expect_ComputedMean", () => {
  assert.equal(avg([{ amount: 1 }, { amount: 3 }], (row) => row.amount + 1), 3);
});

test("When_AvgReceivesNoRows_Expect_Null", () => {
  assert.equal(avg([]), null);
});

test("When_AvgOnlyFindsNullishValues_Expect_Null", () => {
  assert.equal(avg([{ amount: null }, {}], (row) => row.amount), null);
});

test("When_MinReceivesFieldAccessor_Expect_SmallestPresentValue", () => {
  assert.equal(min([{ amount: 3 }, { amount: null }, { amount: 1 }], (row) => row.amount), 1);
});

test("When_MinReceivesNoRows_Expect_Null", () => {
  assert.equal(min([]), null);
});

test("When_MaxReceivesFieldAccessor_Expect_LargestPresentValue", () => {
  assert.equal(max([{ amount: 3 }, {}, { amount: 8 }], (row) => row.amount), 8);
});

test("When_MaxReceivesNoRows_Expect_Null", () => {
  assert.equal(max([]), null);
});

test("When_MinAndMaxReceiveNoAccessor_Expect_RowsAreNumbers", () => {
  assert.equal(min([4, 2, 9]), 2);
  assert.equal(max([4, 2, 9]), 9);
});

// ======================================================================
// Flow construction and iteration protocol
// ======================================================================

test("When_FlowIsCalledWithArray_Expect_FlowWithSameRows", () => {
  const result = sibyl([1, 2, 3]);

  assert.equal(result instanceof Flow, true);
  assert.deepEqual(result.toArray(), [1, 2, 3]);
});

test("When_FromAliasIsUsed_Expect_SameBehaviorAsFlow", () => {
  assert.deepEqual(from([1, 2, 3]).toArray(), [1, 2, 3]);
});

test("When_FlowFromStaticIsUsed_Expect_FlowInstance", () => {
  const result = Flow.from([1, 2]);

  assert.equal(result instanceof Flow, true);
  assert.deepEqual(result.toArray(), [1, 2]);
});

test("When_SourceIsSet_Expect_EachElementBecomesARow", () => {
  assert.deepEqual(sibyl(new Set(["a", "b", "a"])).toArray(), ["a", "b"]);
});

test("When_SourceIsGenerator_Expect_ValuesAreConsumedLazily", () => {
  function* numbers() {
    yield 1;
    yield 2;
    yield 3;
  }

  assert.deepEqual(sibyl(numbers()).toArray(), [1, 2, 3]);
});

test("When_SourceIsAnotherFlow_Expect_ItIsIterable", () => {
  assert.deepEqual(sibyl(sibyl([1, 2])).toArray(), [1, 2]);
});

test("When_SourceIsString_Expect_CharactersBecomeRows", () => {
  assert.deepEqual(sibyl("abc").toArray(), ["a", "b", "c"]);
});

test("When_FlowIsSpread_Expect_IterableProtocolIsImplemented", () => {
  assert.deepEqual([...sibyl([1, 2, 3])], [1, 2, 3]);
});

test("When_FlowIsUsedInForOf_Expect_AllRowsAreVisitedInOrder", () => {
  const seen = [];

  for (const row of sibyl(["a", "b", "c"])) seen.push(row);

  assert.deepEqual(seen, ["a", "b", "c"]);
});

test("When_FlowInstanceIsCreated_Expect_ItIsFrozen", () => {
  assert.equal(Object.isFrozen(sibyl([1])), true);
});

test("When_LazyStepIsApplied_Expect_OriginalFlowRemainsUnchanged", () => {
  const base = sibyl([1, 2, 3]);
  const filtered = base.filter((value) => value > 1);

  assert.deepEqual(base.toArray(), [1, 2, 3]);
  assert.deepEqual(filtered.toArray(), [2, 3]);
});

test("When_SourceIsGeneratorFlowAndIteratedTwice_Expect_SecondPassIsEmpty", () => {
  function* numbers() {
    yield 1;
    yield 2;
  }

  const result = sibyl(numbers());

  assert.deepEqual(result.toArray(), [1, 2]);
  assert.deepEqual(result.toArray(), []);
});

// ======================================================================
// filter(): WHERE / HAVING
// ======================================================================

test("When_FilterPredicateMatchesSomeRows_Expect_OnlyMatchingRows", () => {
  const result = sibyl([1, 2, 3, 4]).filter((value) => value % 2 === 0);

  assert.deepEqual(result.toArray(), [2, 4]);
});

test("When_FilterPredicateMatchesNoRows_Expect_EmptyResult", () => {
  assert.deepEqual(sibyl([1, 3]).filter((value) => value > 10).toArray(), []);
});

test("When_FilterPredicateMatchesEveryRow_Expect_AllRows", () => {
  assert.deepEqual(sibyl([1, 2]).filter(() => true).toArray(), [1, 2]);
});

test("When_FilterIsCreated_Expect_SourceIsNotConsumedUntilTerminal", () => {
  let calls = 0;
  const result = sibyl([1, 2, 3]).filter((value) => {
    calls++;
    return value > 1;
  });

  assert.equal(calls, 0);
  assert.deepEqual(result.toArray(), [2, 3]);
  assert.equal(calls, 3);
});

test("When_FiltersAreChained_Expect_AllPredicatesAreApplied", () => {
  const result = sibyl([1, 2, 3, 4, 5, 6])
    .filter((value) => value % 2 === 0)
    .filter((value) => value > 2);

  assert.deepEqual(result.toArray(), [4, 6]);
});

test("When_FilterReceivesObjects_Expect_PredicateReceivesWholeRow", () => {
  const rows = [{ active: true, name: "a" }, { active: false, name: "b" }];

  assert.deepEqual(sibyl(rows).filter((row) => row.active).toArray(), [{ active: true, name: "a" }]);
});

// ======================================================================
// map(): row -> row (full replacement)
// ======================================================================

test("When_MapReceivesFunction_Expect_EachRowReplaced", () => {
  const rows = [{ id: 1 }, { id: 2 }];

  assert.deepEqual(sibyl(rows).map((row) => ({ value: row.id * 10 })).toArray(), [
    { value: 10 },
    { value: 20 },
  ]);
});

test("When_MapIsCreated_Expect_SourceIsNotConsumedUntilTerminal", () => {
  let calls = 0;
  const rows = [{ id: 1 }, { id: 2 }];

  const pipeline = sibyl(rows).map((row) => {
    calls++;
    return { id: row.id };
  });

  assert.equal(calls, 0);
  assert.deepEqual(pipeline.first(), { id: 1 });
  assert.equal(calls, 1);
});

// ======================================================================
// flatMap() / unnest() / explode(): UNNEST
// ======================================================================

test("When_SelectorReturnsNestedArray_Expect_EachElementToBecomeARow", () => {
  const orders = [
    { id: 1, pedido: { lineas: [{ sku: "A" }, { sku: "B" }] } },
    { id: 2, pedido: { lineas: [{ sku: "C" }] } },
  ];

  assert.deepEqual(
    sibyl(orders).flatMap((order) => order.pedido?.lineas).toArray(),
    [{ sku: "A" }, { sku: "B" }, { sku: "C" }],
  );
});

test("When_UnnestAndExplodeAreCalled_Expect_TheSameRowsAsFlatMap", () => {
  const rows = [{ items: ["a", "b"] }];

  assert.deepEqual(sibyl(rows).unnest((row) => row.items).toArray(), ["a", "b"]);
  assert.deepEqual(sibyl(rows).explode((row) => row.items).toArray(), ["a", "b"]);
});

test("When_SelectorIsAFunction_Expect_IterableValuesToBeExpanded", () => {
  const rows = [{ count: 2 }, { count: 1 }];

  const result = sibyl(rows)
    .flatMap((row) => Array.from({ length: row.count }, (_, index) => index))
    .toArray();

  assert.deepEqual(result, [0, 1, 0]);
});

test("When_SelectedValueIsMissingNullOrScalar_Expect_OnlyPresentValuesToBeEmitted", () => {
  const rows = [
    {},
    { value: null },
    { value: 7 },
    { value: "texto" },
  ];

  assert.deepEqual(sibyl(rows).flatMap((row) => row.value).toArray(), [7, "texto"]);
});

test("When_TakeStopsFlatMap_Expect_SourceAndNestedGeneratorToRemainLazy", () => {
  let generatedValues = 0;
  let consumedRows = 0;

  function* rows() {
    while (true) {
      consumedRows++;
      yield {};
    }
  }

  function* values() {
    while (true) {
      generatedValues++;
      yield generatedValues;
    }
  }

  assert.deepEqual(sibyl(rows()).flatMap(() => values()).take(2).toArray(), [1, 2]);
  assert.equal(consumedRows, 1);
  assert.equal(generatedValues, 2);
});

test("When_SelectorReturnsSet_Expect_EachElementEmitted", () => {
  const rows = [{ values: new Set([1, 2]) }];

  assert.deepEqual(sibyl(rows).flatMap((row) => row.values).toArray(), [1, 2]);
});

test("When_SelectorReturnsNestedArrays_Expect_InnerArraysBecomeRows", () => {
  const rows = [{ values: [[1, 2], [3]] }];

  assert.deepEqual(sibyl(rows).flatMap((row) => row.values).toArray(), [[1, 2], [3]]);
});

test("When_SelectorReturnsEmptyIterable_Expect_NoRows", () => {
  const rows = [{ values: [] }, { values: [1] }];

  assert.deepEqual(sibyl(rows).flatMap((row) => row.values).toArray(), [1]);
});

test("When_AllThreeUnnestAliasesReceiveTheSameSelector_Expect_IdenticalResults", () => {
  const rows = [{ items: [1, 2] }, { items: [3] }];

  const viaFlatMap = sibyl(rows).flatMap((row) => row.items).toArray();
  const viaUnnest = sibyl(rows).unnest((row) => row.items).toArray();
  const viaExplode = sibyl(rows).explode((row) => row.items).toArray();

  assert.deepEqual(viaUnnest, viaFlatMap);
  assert.deepEqual(viaExplode, viaFlatMap);
});

// ======================================================================
// derive(): SELECT *, expr
// ======================================================================

test("When_DeriveReceivesFunction_Expect_NewColumnAdded", () => {
  const result = sibyl([{ id: 1 }]).derive((row) => ({ double: row.id * 2 }));

  assert.deepEqual(result.toArray(), [{ id: 1, double: 2 }]);
});

test("When_DeriveReceivesObjectOfFunctions_Expect_MultipleColumnsAdded", () => {
  const result = sibyl([{ id: 1 }]).derive({
    double: (row) => row.id * 2,
    label: (row) => `#${row.id}`,
  });

  assert.deepEqual(result.toArray(), [{ id: 1, double: 2, label: "#1" }]);
});

test("When_DeriveReceivesObjectOfAccessors_Expect_ValueCopied", () => {
  const rows = [{ user: { name: "Ada" } }];

  assert.deepEqual(sibyl(rows).derive({ who: (row) => row.user?.name }).toArray(), [
    { user: { name: "Ada" }, who: "Ada" },
  ]);
});

test("When_DeriveOverwritesExistingColumn_Expect_NewValue", () => {
  const result = sibyl([{ id: 1, name: "Ada" }]).derive({ id: (row) => row.id + 10 });

  assert.deepEqual(result.toArray(), [{ id: 11, name: "Ada" }]);
});

test("When_DeriveFunctionReturnsNull_Expect_RowRemainsUnchanged", () => {
  assert.deepEqual(sibyl([{ id: 1 }]).derive(() => null).toArray(), [{ id: 1 }]);
});

test("When_DeriveBuildsTemplateLiteral_Expect_FormattedColumn", () => {
  const result = sibyl([{ id: 2 }]).derive((row) => ({ label: `Item #${row.id}` }));

  assert.deepEqual(result.toArray(), [{ id: 2, label: "Item #2" }]);
});

test("When_DeriveUsesNullishCoalescing_Expect_SafeDefaultValue", () => {
  const rows = [{ user: { name: "Ada" } }, { user: null }];
  const result = sibyl(rows).derive((row) => ({ name: row.user?.name ?? "anonymous" }));

  assert.deepEqual(result.toArray(), [
    { user: { name: "Ada" }, name: "Ada" },
    { user: null, name: "anonymous" },
  ]);
});

test("When_DeriveIsApplied_Expect_OriginalRowsAreNotMutated", () => {
  const rows = [{ id: 1 }];

  sibyl(rows).derive({ double: (row) => row.id * 2 }).toArray();

  assert.deepEqual(rows, [{ id: 1 }]);
});

test("When_DeriveEnrichesRow_Expect_LaterStepReadsNewField", () => {
  const rows = [{ amount: 100 }, { amount: 50 }];

  const result = sibyl(rows)
    .derive((row) => ({ withTax: row.amount * 1.21 }))
    .filter((row) => row.withTax > 100)
    .toArray();

  assert.deepEqual(result, [{ amount: 100, withTax: 121 }]);
});

test("When_AccessorUsesOptionalChaining_Expect_SafeNestedRead", () => {
  const rows = [{ user: { address: { city: "Madrid" } } }, { user: {} }];

  assert.deepEqual(
    sibyl(rows).project({ city: (row) => row.user?.address?.city }).toArray(),
    [{ city: "Madrid" }, { city: undefined }],
  );
});

// ======================================================================
// project() / select(): SELECT
// ======================================================================

test("When_ProjectReceivesAliasAccessor_Expect_OnlyThatColumn", () => {
  const rows = [{ id: 1, name: "Ada", age: 36 }];

  assert.deepEqual(sibyl(rows).project({ name: (row) => row.name }).toArray(), [{ name: "Ada" }]);
});

test("When_ProjectAliasesNestedAccessor_Expect_ColumnNamedByAlias", () => {
  const rows = [{ user: { name: "Ada" } }];

  assert.deepEqual(sibyl(rows).project({ name: (row) => row.user?.name }).toArray(), [{ name: "Ada" }]);
});

test("When_ProjectReceivesObjectWithAccessor_Expect_ColumnRenamed", () => {
  const rows = [{ id: 1 }];

  assert.deepEqual(sibyl(rows).project({ identifier: (row) => row.id }).toArray(), [
    { identifier: 1 },
  ]);
});

test("When_ProjectReceivesObjectWithFunction_Expect_ComputedColumn", () => {
  const rows = [{ id: 4 }];

  assert.deepEqual(sibyl(rows).project({ double: (row) => row.id * 2 }).toArray(), [
    { double: 8 },
  ]);
});

test("When_ProjectReceivesFunction_Expect_ReturnedObjectIsMerged", () => {
  const rows = [{ first: "Ada", last: "Lovelace" }];
  const result = sibyl(rows).project((row) => ({ full: `${row.first} ${row.last}` }));

  assert.deepEqual(result.toArray(), [{ full: "Ada Lovelace" }]);
});

test("When_ProjectReceivesMultipleSpecs_Expect_AllColumnsInOrder", () => {
  const rows = [{ id: 1, user: { name: "Ada" } }];

  const result = sibyl(rows)
    .project({ id: (row) => row.id }, { who: (row) => row.user?.name }, (row) => ({ tag: `#${row.id}` }))
    .toArray();

  assert.deepEqual(result, [{ id: 1, who: "Ada", tag: "#1" }]);
});

test("When_ProjectFieldIsMissing_Expect_UndefinedColumnStillCreated", () => {
  const result = sibyl([{ id: 1 }]).project({ missing: (row) => row.missing }).toArray();

  assert.equal(result[0].missing, undefined);
  assert.equal(Object.keys(result[0]).length, 1);
});

test("When_SelectAliasIsUsed_Expect_SameBehaviorAsProject", () => {
  const rows = [{ id: 1, name: "Ada" }];

  assert.deepEqual(sibyl(rows).select({ id: (row) => row.id }).toArray(), [{ id: 1 }]);
});

test("When_ProjectIsApplied_Expect_OriginalRowsAreNotMutated", () => {
  const rows = [{ id: 1, name: "Ada" }];

  sibyl(rows).project({ name: (row) => row.name }).toArray();

  assert.deepEqual(rows, [{ id: 1, name: "Ada" }]);
});

// ======================================================================
// group() / aggregate(): GROUP BY + aggregates
// ======================================================================

test("When_GroupKeyReturnsFieldObject_Expect_RowsGroupedByField", () => {
  const rows = [
    { type: "a", amount: 1 },
    { type: "b", amount: 2 },
    { type: "a", amount: 3 },
  ];

  const result = sibyl(rows).group((row) => ({ type: row.type }), { total: (group) => sum(group, (row) => row.amount) });

  assert.deepEqual(result.toArray(), [
    { type: "a", total: 4 },
    { type: "b", total: 2 },
  ]);
});

test("When_GroupKeyReturnsCompositeObject_Expect_CompositeKey", () => {
  const rows = [
    { type: "a", region: "x", amount: 1 },
    { type: "a", region: "x", amount: 2 },
    { type: "a", region: "y", amount: 3 },
  ];

  const result = sibyl(rows).group((row) => ({ type: row.type, region: row.region }), {
    total: (group) => sum(group, (row) => row.amount),
    n: count,
  });

  assert.deepEqual(result.toArray(), [
    { type: "a", region: "x", total: 3, n: 2 },
    { type: "a", region: "y", total: 3, n: 1 },
  ]);
});

test("When_GroupKeyIsFunction_Expect_CustomKeyObject", () => {
  const rows = [{ name: "Ada" }, { name: "Alan" }, { name: "Linus" }];

  const result = sibyl(rows).group((row) => ({ initial: row.name[0] }), { n: count });

  assert.deepEqual(result.toArray(), [
    { initial: "A", n: 2 },
    { initial: "L", n: 1 },
  ]);
});

test("When_GroupKeyReturnsNestedValue_Expect_KeyObject", () => {
  const rows = [{ user: { country: "ES" } }, { user: { country: "ES" } }];

  assert.deepEqual(sibyl(rows).group((row) => ({ country: row.user?.country }), { n: count }).toArray(), [
    { country: "ES", n: 2 },
  ]);
});

test("When_AggregationIsObject_Expect_AllMetricsComputed", () => {
  const rows = [
    { type: "a", amount: 10 },
    { type: "a", amount: 20 },
  ];

  const result = sibyl(rows).group((row) => ({ type: row.type }), {
    total: (group) => sum(group, (row) => row.amount),
    average: (group) => avg(group, (row) => row.amount),
    n: count,
  });

  assert.deepEqual(result.toArray(), [{ type: "a", total: 30, average: 15, n: 2 }]);
});

test("When_AggregationIsFunction_Expect_ReturnedObjectIsMerged", () => {
  const rows = [{ type: "a" }, { type: "a" }];

  const result = sibyl(rows).group((row) => ({ type: row.type }), (group) => ({ n: group.length }));

  assert.deepEqual(result.toArray(), [{ type: "a", n: 2 }]);
});

test("When_GroupHasNoRows_Expect_NoGroups", () => {
  assert.deepEqual(sibyl([]).group((row) => ({ type: row.type }), { n: count }).toArray(), []);
});

test("When_AggregateAliasIsUsed_Expect_SameBehaviorAsGroup", () => {
  const rows = [{ type: "a" }, { type: "b" }];

  assert.deepEqual(sibyl(rows).aggregate((row) => ({ type: row.type }), { n: count }).toArray(), [
    { type: "a", n: 1 },
    { type: "b", n: 1 },
  ]);
});

test("When_GroupsAreProduced_Expect_FirstSeenOrderIsPreserved", () => {
  const rows = [{ type: "b" }, { type: "a" }, { type: "b" }];

  assert.deepEqual(sibyl(rows).group((row) => ({ type: row.type }), { n: count }).toArray(), [
    { type: "b", n: 2 },
    { type: "a", n: 1 },
  ]);
});

test("When_GroupReturnsKeyAndMetrics_Expect_FlatRow", () => {
  const rows = [{ type: "a", amount: 2 }, { type: "a", amount: 3 }];

  const result = sibyl(rows)
    .group((row) => ({ type: row.type }), {
      n: count,
      total: (group) => sum(group, (row) => row.amount),
    })
    .toArray();

  assert.deepEqual(result, [{ type: "a", n: 2, total: 5 }]);
});

// ======================================================================
// join(): INNER / LEFT JOIN
// ======================================================================

test("When_JoinPredicateMatchesOnField_Expect_InnerJoin", () => {
  const orders = [{ id: 1, item: "A" }, { id: 2, item: "B" }];
  const customers = [{ id: 1, name: "Ada" }];

  assert.deepEqual(sibyl(orders).join(customers, (l, r) => l.id === r.id).toArray(), [
    { id: 1, item: "A", name: "Ada" },
  ]);
});

test("When_JoinKindIsOmitted_Expect_UnmatchedLeftRowsAreDropped", () => {
  const result = sibyl([{ id: 1 }, { id: 2 }]).join([{ id: 2 }], (l, r) => l.id === r.id);

  assert.deepEqual(result.toArray(), [{ id: 2 }]);
});

test("When_JoinKindIsLeft_Expect_UnmatchedLeftRowsAreKept", () => {
  const left = [
    { id: 1, name: "Ada", team: "a" },
    { id: 2, name: "Linus", team: "b" },
    { id: 3, name: "Grace", team: "a" },
  ];
  const right = [{ id: 1, city: "London" }, { id: 3, city: "NY" }];

  assert.deepEqual(sibyl(left).join(right, (l, r) => l.id === r.id, "left").toArray(), [
    { id: 1, name: "Ada", team: "a", city: "London" },
    { id: 2, name: "Linus", team: "b" },
    { id: 3, name: "Grace", team: "a", city: "NY" },
  ]);
});

test("When_JoinPredicateComparesDifferentFields_Expect_Match", () => {
  const left = [{ uid: 1, label: "x" }];
  const right = [{ id: 1, name: "Ada" }];

  assert.deepEqual(sibyl(left).join(right, (l, r) => l.uid === r.id).toArray(), [
    { uid: 1, label: "x", id: 1, name: "Ada" },
  ]);
});

test("When_JoinConditionIsFunction_Expect_PredicateMatchesRows", () => {
  const left = [{ orderId: 1 }];
  const right = [{ id: 1, name: "Ada" }];

  const result = sibyl(left).join(right, (order, customer) => order.orderId === customer.id);

  assert.deepEqual(result.toArray(), [{ orderId: 1, id: 1, name: "Ada" }]);
});

test("When_LeftJoinConditionIsFunctionAndNothingMatches_Expect_LeftRowKept", () => {
  const result = sibyl([{ orderId: 2 }]).join(
    [{ id: 1, name: "Ada" }],
    (order, customer) => order.orderId === customer.id,
    "left",
  );

  assert.deepEqual(result.toArray(), [{ orderId: 2 }]);
});

test("When_RightSideHasMultipleMatches_Expect_OneRowPerMatch", () => {
  const left = [{ key: 1 }];
  const right = [{ key: 1, tag: "a" }, { key: 1, tag: "b" }];

  assert.deepEqual(sibyl(left).join(right, (l, r) => l.key === r.key).toArray(), [
    { key: 1, tag: "a" },
    { key: 1, tag: "b" },
  ]);
});

test("When_BothSidesShareColumnNames_Expect_RightColumnsTakePrecedence", () => {
  const result = sibyl([{ id: 1, label: "left" }]).join([{ id: 1, label: "right" }], (l, r) => l.id === r.id);

  assert.deepEqual(result.toArray(), [{ id: 1, label: "right" }]);
});

test("When_RightSideIsAFlow_Expect_ItIsAcceptedAsSource", () => {
  const result = sibyl([{ id: 1 }]).join(sibyl([{ id: 1, name: "Ada" }]), (l, r) => l.id === r.id);

  assert.deepEqual(result.toArray(), [{ id: 1, name: "Ada" }]);
});

test("When_RightSideIsASet_Expect_ItIsAcceptedAsSource", () => {
  const result = sibyl([{ id: 1 }]).join(new Set([{ id: 1, name: "Ada" }]), (l, r) => l.id === r.id);

  assert.deepEqual(result.toArray(), [{ id: 1, name: "Ada" }]);
});

test("When_LeftJoinHasEmptyRightSide_Expect_AllLeftRowsKept", () => {
  const result = sibyl([{ id: 1 }, { id: 2 }]).join([], (l, r) => l.id === r.id, "left");

  assert.deepEqual(result.toArray(), [{ id: 1 }, { id: 2 }]);
});

test("When_JoinIsEvaluated_Expect_RightSideIsMaterializedOnlyOnce", () => {
  let reads = 0;

  function* rightRows() {
    reads++;
    yield { id: 1, city: "London" };
    reads++;
    yield { id: 2, city: "Paris" };
  }

  const left = [{ id: 1 }, { id: 1 }, { id: 2 }];
  sibyl(left).join(rightRows(), (l, r) => l.id === r.id).toArray();

  assert.equal(reads, 2);
});

test("When_JoinIsApplied_Expect_BothSourcesAreNotMutated", () => {
  const left = [{ id: 1, label: "left" }];
  const right = [{ id: 1, label: "right" }];

  sibyl(left).join(right, (l, r) => l.id === r.id).toArray();

  assert.deepEqual(left, [{ id: 1, label: "left" }]);
  assert.deepEqual(right, [{ id: 1, label: "right" }]);
});

test("When_JoinMergesRightFields_Expect_FinalRowEnriched", () => {
  const employees = [{ id: 1, name: "Ada" }];
  const teams = [{ ownerId: 1, team: "core" }];

  const result = sibyl(employees)
    .join(teams, (employee, team) => employee.id === team.ownerId)
    .map((row) => ({ name: row.name, team: row.team }))
    .toArray();

  assert.deepEqual(result, [{ name: "Ada", team: "core" }]);
});

// ======================================================================
// sort(): ORDER BY
// ======================================================================

test("When_SortByReceivesSelector_Expect_AscendingOrderByDefault", () => {
  const rows = [{ age: 30 }, { age: 20 }, { age: 40 }];

  assert.deepEqual(sibyl(rows).sortBy((row) => row.age).toArray(), [
    { age: 20 },
    { age: 30 },
    { age: 40 },
  ]);
});

test("When_SortByDirectionIsDesc_Expect_DescendingOrder", () => {
  const rows = [{ age: 30 }, { age: 20 }, { age: 40 }];

  assert.deepEqual(sibyl(rows).sortBy((row) => row.age, "desc").toArray(), [
    { age: 40 },
    { age: 30 },
    { age: 20 },
  ]);
});

test("When_SortBySelectorReadsNestedValue_Expect_OrderedByIt", () => {
  const rows = [{ user: { age: 30 } }, { user: { age: 20 } }];

  assert.deepEqual(sibyl(rows).sortBy((row) => row.user?.age).toArray(), [
    { user: { age: 20 } },
    { user: { age: 30 } },
  ]);
});

test("When_SortReceivesComparatorFunction_Expect_CustomOrder", () => {
  const rows = [{ age: 30 }, { age: 20 }];

  const result = sibyl(rows).sort((a, b) => b.age - a.age);

  assert.deepEqual(result.toArray(), [{ age: 30 }, { age: 20 }]);
});

test("When_SortReceivesComparatorWithMultipleKeys_Expect_KeysAppliedInOrder", () => {
  const rows = [
    { team: "a", age: 30 },
    { team: "a", age: 20 },
    { team: "b", age: 40 },
  ];

  const result = sibyl(rows).sort((a, b) => a.team.localeCompare(b.team) || b.age - a.age);

  assert.deepEqual(result.toArray(), [
    { team: "a", age: 30 },
    { team: "a", age: 20 },
    { team: "b", age: 40 },
  ]);
});

test("When_SortBySelectorHasNoDirection_Expect_AscendingByDefault", () => {
  const rows = [{ team: "b" }, { team: "a" }];

  assert.deepEqual(sibyl(rows).sortBy((row) => row.team).toArray(), [{ team: "a" }, { team: "b" }]);
});

test("When_SortFindsEqualKeys_Expect_OriginalOrderIsPreserved", () => {
  const rows = [{ key: 1, id: "a" }, { key: 1, id: "b" }, { key: 0, id: "c" }];

  assert.deepEqual(sibyl(rows).sortBy((row) => row.key).toArray(), [
    { key: 0, id: "c" },
    { key: 1, id: "a" },
    { key: 1, id: "b" },
  ]);
});

test("When_SortAscendingFindsNullishValues_Expect_TheyGoLast", () => {
  const rows = [{ value: 3 }, { value: null }, { value: 1 }];

  assert.deepEqual(sibyl(rows).sortBy((row) => row.value).toArray(), [
    { value: 1 },
    { value: 3 },
    { value: null },
  ]);
});

test("When_SortDescendingFindsNullishValues_Expect_TheyGoFirst", () => {
  const rows = [{ value: 3 }, { value: null }, { value: 1 }];

  assert.deepEqual(sibyl(rows).sortBy((row) => row.value, "desc").toArray(), [
    { value: null },
    { value: 3 },
    { value: 1 },
  ]);
});

test("When_SortFindsTwoNullishValues_Expect_TheirRelativeOrderIsPreserved", () => {
  const rows = [{ id: "a", value: null }, { id: "b", value: null }];

  assert.deepEqual(sibyl(rows).sortBy((row) => row.value).toArray(), rows);
});

test("When_SortIsApplied_Expect_OriginalOrderIsNotMutated", () => {
  const rows = [{ value: 2 }, { value: 1 }];

  sibyl(rows).sortBy((row) => row.value).toArray();

  assert.deepEqual(rows, [{ value: 2 }, { value: 1 }]);
});

test("When_SortReceivesNoRows_Expect_EmptyResult", () => {
  assert.deepEqual(sibyl([]).sortBy((row) => row.value).toArray(), []);
});

// ======================================================================
// take(): LIMIT
// ======================================================================

test("When_TakeReceivesPositiveCount_Expect_FirstNRows", () => {
  assert.deepEqual(sibyl([1, 2, 3, 4]).take(2).toArray(), [1, 2]);
});

test("When_TakeReceivesZero_Expect_EmptyResult", () => {
  assert.deepEqual(sibyl([1, 2, 3]).take(0).toArray(), []);
});

test("When_TakeReceivesNegativeCount_Expect_EmptyResult", () => {
  assert.deepEqual(sibyl([1, 2, 3]).take(-1).toArray(), []);
});

test("When_TakeExceedsRowCount_Expect_AllRows", () => {
  assert.deepEqual(sibyl([1, 2]).take(10).toArray(), [1, 2]);
});

test("When_TakeStopsAnInfiniteSource_Expect_SourceConsumedOnlyAsNeeded", () => {
  let consumed = 0;

  function* numbers() {
    while (true) {
      consumed++;
      yield consumed;
    }
  }

  assert.deepEqual(sibyl(numbers()).take(3).toArray(), [1, 2, 3]);
  assert.equal(consumed, 3);
});

test("When_TakeFollowsSkip_Expect_WindowOfRows", () => {
  assert.deepEqual(sibyl([1, 2, 3, 4, 5]).skip(1).take(2).toArray(), [2, 3]);
});

// ======================================================================
// skip(): OFFSET
// ======================================================================

test("When_SkipReceivesPositiveCount_Expect_RowsAfterOffset", () => {
  assert.deepEqual(sibyl([1, 2, 3, 4]).skip(2).toArray(), [3, 4]);
});

test("When_SkipReceivesZero_Expect_AllRows", () => {
  assert.deepEqual(sibyl([1, 2, 3]).skip(0).toArray(), [1, 2, 3]);
});

test("When_SkipExceedsRowCount_Expect_EmptyResult", () => {
  assert.deepEqual(sibyl([1, 2]).skip(5).toArray(), []);
});

test("When_SkipReceivesNegativeCount_Expect_AllRows", () => {
  assert.deepEqual(sibyl([1, 2, 3]).skip(-1).toArray(), [1, 2, 3]);
});

test("When_SkipIsCreated_Expect_SourceIsNotConsumedUntilTerminal", () => {
  let consumed = 0;

  function* numbers() {
    number0: while (true) {
      consumed++;
      yield consumed;
    }
  }

  const skipped = sibyl(numbers()).skip(2);

  assert.equal(consumed, 0);
  assert.deepEqual(skipped.take(1).toArray(), [3]);
  assert.equal(consumed, 3);
});

test("When_DropAliasIsUsed_Expect_SameAsSkip", () => {
  assert.deepEqual(sibyl([1, 2, 3, 4]).drop(2).toArray(), [3, 4]);
});

test("When_SkipFollowsTake_Expect_OffsetAppliedToLimitedRows", () => {
  assert.deepEqual(sibyl([1, 2, 3, 4, 5]).take(4).skip(2).toArray(), [3, 4]);
});

// ======================================================================
// pivot(): PIVOT (rows -> columns)
// ======================================================================

const sales = [
  { region: "north", quarter: "Q1", amount: 10 },
  { region: "north", quarter: "Q2", amount: 20 },
  { region: "south", quarter: "Q1", amount: 5 },
  { region: "south", quarter: "Q1", amount: 7 },
];

test("When_PivotOmitsAggregation_Expect_SumByDefault", () => {
  assert.deepEqual(sibyl(sales).pivot((row) => ({ region: row.region }), (row) => row.quarter, (row) => row.amount).toArray(), [
    { region: "north", Q1: 10, Q2: 20 },
    { region: "south", Q1: 12, Q2: null },
  ]);
});

test("When_PivotAggregationIsSum_Expect_CellTotals", () => {
  assert.deepEqual(sibyl(sales).pivot((row) => ({ region: row.region }), (row) => row.quarter, (row) => row.amount, "sum").toArray(), [
    { region: "north", Q1: 10, Q2: 20 },
    { region: "south", Q1: 12, Q2: null },
  ]);
});

test("When_PivotAggregationIsCount_Expect_CellRowCounts", () => {
  assert.deepEqual(sibyl(sales).pivot((row) => ({ region: row.region }), (row) => row.quarter, (row) => row.amount, "count").toArray(), [
    { region: "north", Q1: 1, Q2: 1 },
    { region: "south", Q1: 2, Q2: null },
  ]);
});

test("When_PivotAggregationIsAvg_Expect_CellAverages", () => {
  assert.deepEqual(sibyl(sales).pivot((row) => ({ region: row.region }), (row) => row.quarter, (row) => row.amount, "avg").toArray(), [
    { region: "north", Q1: 10, Q2: 20 },
    { region: "south", Q1: 6, Q2: null },
  ]);
});

test("When_PivotAggregationIsMin_Expect_CellMinimums", () => {
  assert.deepEqual(sibyl(sales).pivot((row) => ({ region: row.region }), (row) => row.quarter, (row) => row.amount, "min").toArray(), [
    { region: "north", Q1: 10, Q2: 20 },
    { region: "south", Q1: 5, Q2: null },
  ]);
});

test("When_PivotAggregationIsMax_Expect_CellMaximums", () => {
  assert.deepEqual(sibyl(sales).pivot((row) => ({ region: row.region }), (row) => row.quarter, (row) => row.amount, "max").toArray(), [
    { region: "north", Q1: 10, Q2: 20 },
    { region: "south", Q1: 7, Q2: null },
  ]);
});

test("When_PivotAggregationIsFunction_Expect_CustomCellValue", () => {
  const result = sibyl(sales).pivot((row) => ({ region: row.region }), (row) => row.quarter, (row) => row.amount, (rows) => rows.length);

  assert.deepEqual(result.toArray(), [
    { region: "north", Q1: 1, Q2: 1 },
    { region: "south", Q1: 2, Q2: null },
  ]);
});

test("When_PivotRowKeyReturnsCompositeObject_Expect_CompositeRowKey", () => {
  const rows = [
    { region: "a", segment: "x", quarter: "Q1", amount: 1 },
    { region: "a", segment: "y", quarter: "Q2", amount: 2 },
  ];

  assert.deepEqual(sibyl(rows).pivot((row) => ({ region: row.region, segment: row.segment }), (row) => row.quarter, (row) => row.amount).toArray(), [
    { region: "a", segment: "x", Q1: 1, Q2: null },
    { region: "a", segment: "y", Q1: null, Q2: 2 },
  ]);
});

test("When_PivotRowKeyIsFunction_Expect_CustomRowKey", () => {
  const rows = [
    { region: "north", quarter: "Q1", amount: 1 },
    { region: "south", quarter: "Q1", amount: 2 },
  ];

  const result = sibyl(rows).pivot(
    (row) => ({ area: row.region.toUpperCase() }),
    (row) => row.quarter,
    (row) => row.amount,
  );

  assert.deepEqual(result.toArray(), [
    { area: "NORTH", Q1: 1 },
    { area: "SOUTH", Q1: 2 },
  ]);
});

test("When_PivotColumnValuesAreNumeric_Expect_ColumnNamesAreStrings", () => {
  const rows = [
    { row: "x", column: 1, value: 10 },
    { row: "x", column: 2, value: 5 },
  ];

  assert.deepEqual(sibyl(rows).pivot((row) => ({ row: row.row }), (row) => row.column, (row) => row.value).toArray(), [
    { 1: 10, 2: 5, row: "x" },
  ]);
});

test("When_PivotDiscoversColumns_Expect_FirstSeenOrder", () => {
  const rows = [
    { row: "x", column: "Q2", value: 1 },
    { row: "x", column: "Q1", value: 2 },
  ];

  assert.deepEqual(sibyl(rows).pivot((row) => ({ row: row.row }), (row) => row.column, (row) => row.value).toArray(), [
    { row: "x", Q2: 1, Q1: 2 },
  ]);
});

test("When_PivotColumnValueIsNull_Expect_StringifiedColumnName", () => {
  const rows = [{ row: "x", column: null, value: 10 }];

  assert.deepEqual(sibyl(rows).pivot((row) => ({ row: row.row }), (row) => row.column, (row) => row.value).toArray(), [
    { row: "x", null: 10 },
  ]);
});

test("When_PivotReceivesNoRows_Expect_EmptyResult", () => {
  assert.deepEqual(sibyl([]).pivot((row) => ({ row: row.row }), (row) => row.column, (row) => row.value).toArray(), []);
});

// ======================================================================
// use(): composable macros / transformations
// ======================================================================

test("When_UseReceivesMacroReturningFlow_Expect_TransformedFlow", () => {
  const evens = (input) => input.filter((value) => value % 2 === 0);

  assert.deepEqual(sibyl([1, 2, 3, 4]).use(evens).toArray(), [2, 4]);
});

test("When_UseReceivesMacroReturningArray_Expect_ArrayWrappedInFlow", () => {
  const doubled = (input) => input.toArray().map((value) => value * 2);

  const result = sibyl([1, 2, 3]).use(doubled);

  assert.equal(result instanceof Flow, true);
  assert.deepEqual(result.toArray(), [2, 4, 6]);
});

test("When_MacrosAreChained_Expect_TransformationsComposed", () => {
  const evens = (input) => input.filter((value) => value % 2 === 0);
  const doubled = (input) => input.derive((value) => ({ value: value * 2 }));

  const result = sibyl([1, 2, 3, 4]);
  const composed = (input) => doubled(evens(input));

  assert.deepEqual(sibyl([1, 2, 3, 4]).use(evens).use(doubled).toArray(), [
    { value: 4 },
    { value: 8 },
  ]);
  assert.deepEqual(sibyl([1, 2, 3, 4]).use(composed).toArray(), [
    { value: 4 },
    { value: 8 },
  ]);
});

test("When_UseInvokesMacro_Expect_MacroReceivesCurrentFlow", () => {
  const base = sibyl([1, 2]);
  let received;

  base.use((input) => {
    received = input;
    return input;
  });

  assert.equal(received, base);
});


test("When_PipeReceivesFlowFunction_Expect_FlowTransformed", () => {
  const soloPares = (flow) => flow.filter((value) => value % 2 === 0);

  assert.deepEqual(sibyl([1, 2, 3, 4]).pipe(soloPares).toArray(), [2, 4]);
});

test("When_PipeReceivesSeveralFunctions_Expect_LeftToRightComposition", () => {
  const soloPares = (flow) => flow.filter((value) => value % 2 === 0);
  const dobles = (flow) => flow.map((value) => value * 2);

  assert.deepEqual(sibyl([1, 2, 3, 4]).pipe(soloPares, dobles).toArray(), [4, 8]);
});

test("When_PipeIsMixedWithMap_Expect_BothApplied", () => {
  const conEtiqueta = (flow) => flow.map((value) => ({ value, etiqueta: "n" + value }));

  assert.deepEqual(
    sibyl([1, 2, 3]).pipe(conEtiqueta).map((row) => row.etiqueta).toArray(),
    ["n1", "n2", "n3"],
  );
});

test("When_PipeReturnsPlainArray_Expect_ItIsWrappedInFlow", () => {
  const dobles = (flow) => flow.toArray().map((value) => value * 2);

  const result = sibyl([1, 2, 3]).pipe(dobles);

  assert.equal(result instanceof Flow, true);
  assert.deepEqual(result.toArray(), [2, 4, 6]);
});

test("When_PipeReceivesNoSteps_Expect_SameFlow", () => {
  const base = sibyl([1, 2, 3]);

  assert.deepEqual(base.pipe().toArray(), [1, 2, 3]);
});

test("When_PipeReturnsNonIterable_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).pipe(() => 42));
});

test("When_PipeReceivesNonFunction_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).pipe("filter"));
});

test("When_UseMacroReturnsEmptyArray_Expect_EmptyFlow", () => {
  assert.deepEqual(sibyl([1, 2]).use(() => []).toArray(), []);
});

// ======================================================================
// tee(): fork a flow into independent branches
// ======================================================================

test("When_TeeReceivesNoCount_Expect_TwoBranches", () => {
  const branches = sibyl([1, 2, 3]).tee();

  assert.equal(branches.length, 2);
  assert.deepEqual(branches[0].toArray(), [1, 2, 3]);
  assert.deepEqual(branches[1].toArray(), [1, 2, 3]);
});

test("When_TeeReceivesThree_Expect_ThreeBranchesWithSameRows", () => {
  const branches = sibyl([1, 2]).tee(3);

  assert.equal(branches.length, 3);
  assert.deepEqual(branches.map((branch) => branch.toArray()), [[1, 2], [1, 2], [1, 2]]);
});

test("When_TeeReceivesZero_Expect_NoBranches", () => {
  assert.equal(sibyl([1, 2]).tee(0).length, 0);
});

test("When_TeeReceivesOne_Expect_OneBranch", () => {
  const branches = sibyl([1, 2]).tee(1);

  assert.equal(branches.length, 1);
  assert.deepEqual(branches[0].toArray(), [1, 2]);
});

test("When_TeeBranchesAreConsumed_Expect_SourceIsReadOnlyOnce", () => {
  let reads = 0;

  function* source() {
    reads++;
    yield 1;
    reads++;
    yield 2;
    reads++;
    yield 3;
  }

  const [first, second] = sibyl(source()).tee(2);

  assert.deepEqual(first.toArray(), [1, 2, 3]);
  assert.equal(reads, 3);
  assert.deepEqual(second.toArray(), [1, 2, 3]);
  assert.equal(reads, 3);
});

test("When_OneBranchIsPartiallyConsumed_Expect_OtherBranchReceivesAllRows", () => {
  const [first, second] = sibyl([1, 2, 3]).tee(2);

  assert.deepEqual(first.take(1).toArray(), [1]);
  assert.deepEqual(second.toArray(), [1, 2, 3]);
});

test("When_TeeBranchesAreConsumedInterleaved_Expect_SharedBufferKeepsOrder", () => {
  const [first, second] = sibyl([1, 2, 3]).tee(2);
  const firstIterator = first[Symbol.iterator]();
  const secondIterator = second[Symbol.iterator]();

  assert.deepEqual(firstIterator.next(), { value: 1, done: false });
  assert.deepEqual(secondIterator.next(), { value: 1, done: false });
  assert.deepEqual(firstIterator.next(), { value: 2, done: false });
  assert.deepEqual(secondIterator.next(), { value: 2, done: false });
  assert.deepEqual(firstIterator.next(), { value: 3, done: false });
  assert.deepEqual(secondIterator.next(), { value: 3, done: false });
  assert.deepEqual(firstIterator.next(), { value: undefined, done: true });
  assert.deepEqual(secondIterator.next(), { value: undefined, done: true });
});

test("When_TeeBranchesReceiveDifferentTransformations_Expect_IndependentResults", () => {
  const [evens, doubles] = sibyl([1, 2, 3, 4]).tee(2);

  assert.deepEqual(evens.filter((value) => value % 2 === 0).toArray(), [2, 4]);
  assert.deepEqual(doubles.derive((value) => ({ value: value * 2 })).toArray(), [
    { value: 2 },
    { value: 4 },
    { value: 6 },
    { value: 8 },
  ]);
});

test("When_TeeSourceIsEmpty_Expect_EmptyBranches", () => {
  const [first, second] = sibyl([]).tee(2);

  assert.deepEqual(first.toArray(), []);
  assert.deepEqual(second.toArray(), []);
});

// ======================================================================
// Terminal operators: toArray, first, last, count, reduce, forEach
// ======================================================================

test("When_ToArrayIsCalled_Expect_NewArrayWithAllRows", () => {
  const rows = [1, 2, 3];
  const result = sibyl(rows).toArray();

  assert.deepEqual(result, [1, 2, 3]);
  assert.equal(result === rows, false);
});

test("When_FirstIsCalledWithoutPredicate_Expect_FirstRow", () => {
  assert.equal(sibyl([10, 20, 30]).first(), 10);
});

test("When_FirstIsCalledWithPredicate_Expect_FirstMatchingRow", () => {
  const rows = [{ age: 10 }, { age: 20 }, { age: 30 }];

  assert.deepEqual(sibyl(rows).first((row) => row.age >= 18), { age: 20 });
});

test("When_FirstFindsNoMatch_Expect_Undefined", () => {
  assert.equal(sibyl([1, 2]).first((value) => value > 10), undefined);
});

test("When_FirstIsCalledOnEmptyFlow_Expect_Undefined", () => {
  assert.equal(sibyl([]).first(), undefined);
});

test("When_LastIsCalled_Expect_LastRow", () => {
  assert.equal(sibyl([10, 20, 30]).last(), 30);
});

test("When_LastIsCalledOnEmptyFlow_Expect_Undefined", () => {
  assert.equal(sibyl([]).last(), undefined);
});

test("When_CountIsCalled_Expect_NumberOfRows", () => {
  assert.equal(sibyl([1, 2, 3]).filter((value) => value > 1).count(), 2);
});

test("When_CountIsCalledOnEmptyFlow_Expect_Zero", () => {
  assert.equal(sibyl([]).count(), 0);
});

test("When_ReduceReceivesInitialValue_Expect_AccumulatedResult", () => {
  assert.equal(sibyl([1, 2, 3, 4]).reduce((acc, value) => acc + value, 0), 10);
});

test("When_ReduceBuildsAString_Expect_ConcatenatedResult", () => {
  assert.equal(
    sibyl(["a", "b", "c"]).reduce((acc, value) => acc + value, ""),
    "abc",
  );
});

test("When_ReduceBuildsAnObject_Expect_AccumulatorUpdatedPerRow", () => {
  const result = sibyl([{ id: 1 }, { id: 2 }]).reduce((acc, row) => {
    acc[row.id] = true;
    return acc;
  }, {});

  assert.deepEqual(result, { 1: true, 2: true });
});

test("When_ForEachIsCalled_Expect_EveryRowVisitedInOrder", () => {
  const seen = [];

  const result = sibyl([1, 2, 3]).forEach((value) => seen.push(value));

  assert.deepEqual(seen, [1, 2, 3]);
  assert.equal(result, undefined);
});

test("When_TerminalIsCalled_Expect_PendingStepsRunOnlyOnce", () => {
  let calls = 0;
  const pipeline = sibyl([1, 2, 3]).derive((value) => {
    calls++;
    return { value: value * 2 };
  });

  assert.equal(calls, 0);
  assert.deepEqual(pipeline.first(), { value: 2 });
  assert.equal(calls, 1);
});

// ======================================================================
// End-to-end pipelines (grammar: program, declaration, pipeline, macro)
// ======================================================================

test("When_PipelineCombinesFilterJoinGroupSelectSortAndTake_Expect_RankedSummary", () => {
  const salesRows = [
    { clientId: 1, category: "Electronics", date: "2025-02-01", amount: 100 },
    { clientId: 1, category: "Electronics", date: "2025-03-01", amount: 50 },
    { clientId: 2, category: "Electronics", date: "2025-01-15", amount: 200 },
    { clientId: 1, category: "Books", date: "2025-04-01", amount: 30 },
    { clientId: 3, category: "Electronics", date: "2024-12-01", amount: 999 },
  ];
  const clients = [
    { id: 1, name: "Ada" },
    { id: 2, name: "Linus" },
    { id: 3, name: "Grace" },
  ];

  const result = sibyl(salesRows)
    .filter((sale) => sale.category === "Electronics" && sale.date >= "2025-01-01")
    .join(clients, (sale, client) => sale.clientId === client.id)
    .group(
      (row) => ({ clientId: row.clientId, name: row.name }),
      (rows) => ({ orders: count(rows), total: sum(rows, (row) => row.amount) }),
    )
    .filter((group) => group.total > 100)
    .select({ name: (row) => row.name, orders: (row) => row.orders, total: (row) => row.total })
    .sortBy((row) => row.total, "desc")
    .take(5)
    .toArray();

  assert.deepEqual(result, [
    { name: "Linus", orders: 1, total: 200 },
    { name: "Ada", orders: 2, total: 150 },
  ]);
});

test("When_PipelineCombinesDeriveUnnestGroupAndSort_Expect_LineSummary", () => {
  const orders = [
    {
      customer: "Ada",
      lines: [{ sku: "A", qty: 2, price: 10 }, { sku: "B", qty: 1, price: 5 }],
    },
    { customer: "Linus", lines: [{ sku: "A", qty: 1, price: 10 }] },
  ];

  const result = sibyl(orders)
    .derive({
      lines: (order) =>
        order.lines.map((line) => ({ customer: order.customer, ...line })),
    })
    .unnest((order) => order.lines)
    .derive({ lineTotal: (line) => line.qty * line.price })
    .group((row) => ({ customer: row.customer }), {
      total: (lines) => sum(lines, (row) => row.lineTotal),
      units: (lines) => sum(lines, (row) => row.qty),
    })
    .sortBy((row) => row.total, "desc")
    .toArray();

  assert.deepEqual(result, [
    { customer: "Ada", total: 25, units: 3 },
    { customer: "Linus", total: 10, units: 1 },
  ]);
});

test("When_InfiniteGeneratorIsFilteredDerivedProjectedAndTaken_Expect_BoundedWork", () => {
  let generated = 0;

  function* numbers() {
    let value = 1;
    while (true) {
      generated++;
      yield { id: value, value: value++ };
    }
  }

  const result = sibyl(numbers())
    .filter((row) => row.id % 2 === 0)
    .derive((row) => ({ label: `Item #${row.id}` }))
    .project({ id: (row) => row.id, label: (row) => row.label })
    .take(2)
    .toArray();

  assert.deepEqual(result, [
    { id: 2, label: "Item #2" },
    { id: 4, label: "Item #4" },
  ]);
  assert.equal(generated, 4);
});

test("When_TeeIsUsedForSelfJoin_Expect_EachRowMatchedAgainstSameSource", () => {
  const people = [
    { id: 1, name: "Ada", managerId: null },
    { id: 2, name: "Linus", managerId: 1 },
    { id: 3, name: "Grace", managerId: 1 },
  ];

  const [employees, managers] = sibyl(people).tee(2);
  const result = employees
    .join(
      managers.project({ managerId: (row) => row.id, manager: (row) => row.name }),
      (employee, manager) => employee.managerId === manager.managerId,
      "left",
    )
    .project({ name: (row) => row.name, manager: (row) => row.manager })
    .toArray();

  assert.deepEqual(result, [
    { name: "Ada", manager: undefined },
    { name: "Linus", manager: "Ada" },
    { name: "Grace", manager: "Ada" },
  ]);
});

test("When_IntermediateFlowsAreStoredInVariables_Expect_TheyCanBeReused", () => {
  const people = [
    { name: "Ada", age: 36 },
    { name: "Linus", age: 17 },
    { name: "Grace", age: 65 },
  ];

  const adults = sibyl(people).filter((person) => person.age >= 18);
  const names = adults.project({ name: (row) => row.name }).toArray();
  const count = adults.count();

  assert.deepEqual(names, [{ name: "Ada" }, { name: "Grace" }]);
  assert.equal(count, 2);
});

test("When_MacroIsDefinedAndAppliedWithUse_Expect_ReusableTransformation", () => {
  const adults = (input) => input.filter((person) => person.age >= 18);
  const names = (input) => input.project({ name: (row) => row.name });

  const people = [
    { name: "Ada", age: 36 },
    { name: "Linus", age: 17 },
  ];

  assert.deepEqual(sibyl(people).use(adults).use(names).toArray(), [{ name: "Ada" }]);
});

test("When_PipelineReducesValues_Expect_TerminalAccumulator", () => {
  const total = sibyl([{ amount: 10 }, { amount: 5 }, { amount: 20 }])
    .filter((row) => row.amount > 5)
    .reduce((acc, row) => acc + row.amount, 0);

  assert.equal(total, 30);
});

// ======================================================================
// Error handling and argument validation
// ======================================================================

test("When_FlowSourceIsNull_Expect_TypeError", () => {
  expectTypeError(() => new Flow(null));
});

test("When_FlowSourceIsNumber_Expect_TypeError", () => {
  expectTypeError(() => new Flow(42));
});

test("When_FlowSourceIsPlainObject_Expect_TypeError", () => {
  expectTypeError(() => new Flow({ a: 1 }));
});

test("When_FlowFromReceivesNull_Expect_TypeError", () => {
  expectTypeError(() => Flow.from(null));
});

test("When_UseMacroReturnsNonIterable_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).use(() => 42));
});

test("When_JoinOtherSideIsNotIterable_Expect_TypeError", () => {
  expectTypeError(() => sibyl([{ id: 1 }]).join(42, (l, r) => l.id === r.id).toArray());
});

test("When_PivotAggregationNameIsUnknown_Expect_TypeError", () => {
  expectTypeError(() =>
    sibyl([{ row: "x", column: "c", value: 1 }])
      .pivot((row) => ({ row: row.row }), (row) => row.column, (row) => row.value, "mode")
      .toArray(),
  );
});

// ======================================================================
// Function-only specifiers (string paths were removed)
// ======================================================================

test("When_FilterReceivesString_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).filter("id"));
});

test("When_MapReceivesNonFunction_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).map(null));
});

test("When_FlatMapReceivesStringPath_Expect_TypeError", () => {
  expectTypeError(() => sibyl([{ items: [] }]).flatMap("items"));
});

test("When_ProjectReceivesStringPath_Expect_TypeError", () => {
  expectTypeError(() => sibyl([{ a: { b: 1 } }]).project("a.b"));
});

test("When_ProjectAliasValueIsString_Expect_TypeError", () => {
  expectTypeError(() => sibyl([{ id: 1 }]).project({ id: "id" }));
});

test("When_DeriveReceivesStringValue_Expect_TypeError", () => {
  expectTypeError(() => sibyl([{ id: 1 }]).derive({ who: "user.name" }));
});

test("When_SortReceivesFieldName_Expect_TypeError", () => {
  expectTypeError(() => sibyl([{ age: 1 }]).sort("age"));
});

test("When_JoinReceivesFieldName_Expect_TypeError", () => {
  expectTypeError(() => sibyl([{ id: 1 }]).join([{ id: 1 }], "id"));
});

test("When_GroupReceivesFieldName_Expect_TypeError", () => {
  expectTypeError(() => sibyl([{ type: "a" }]).group("type", { n: count }));
});

test("When_AggregateReceivesFieldName_Expect_TypeError", () => {
  expectTypeError(() => sum([{ amount: 1 }], "amount"));
});

test("When_PivotReceivesFieldName_Expect_TypeError", () => {
  expectTypeError(() =>
    sibyl([{ row: "x", column: "c", value: 1 }]).pivot(
      "row",
      (row) => row.column,
      (row) => row.value,
    ),
  );
});

// ======================================================================
// Function factories and fluent application
// ======================================================================

test("When_LibraryIsLoadedAsClassicScript_Expect_GlobalNamespaceIsAvailable", () => {
  assert.equal(typeof globalThis.Sibyl, "object");
  assert.equal(typeof globalThis.sibyl, "function");
  assert.equal(typeof globalThis.from, "function");
  assert.equal(globalThis.sibyl, globalThis.from);
  assert.equal(globalThis.sibyl, sibyl);
  assert.equal(Sibyl.from, from);
  assert.equal(Sibyl.sibyl, sibyl);
  assert.equal(Object.isFrozen(Sibyl), true);
});

test("When_StepFactoryIsAppliedDirectly_Expect_Flow", () => {
  const onlyEven = Sibyl.filter((value) => value % 2 === 0);
  const result = onlyEven([1, 2, 3, 4]);

  assert.equal(result instanceof Flow, true);
  assert.deepEqual(result.toArray(), [2, 4]);
});

test("When_GeneratedStepIsReused_Expect_ItCanBeAppliedToSeveralSources", () => {
  const double = Sibyl.map((value) => value * 2);

  assert.deepEqual(double([1, 2]).toArray(), [2, 4]);
  assert.deepEqual(double([3, 4]).toArray(), [6, 8]);
});

test("When_ApplyReceivesGeneratedFunctions_Expect_LeftToRightApplication", () => {
  const onlyOdd = Sibyl.filter((value) => value % 2 === 1);
  const timesTen = Sibyl.map((value) => value * 10);
  const firstTwo = Sibyl.take(2);

  const result = from([1, 2, 3, 4, 5]).apply(onlyOdd, timesTen, firstTwo);

  assert.deepEqual(result.toArray(), [10, 30]);
});

test("When_PipeFunctionReceivesGeneratedFunctions_Expect_ReusableQuery", () => {
  const rows = [
    { name: "Linus", age: 17 },
    { name: "Ada", age: 36 },
    { name: "Grace", age: 65 },
  ];

  const adultsByName = Sibyl.pipe(
    Sibyl.filter((row) => row.age >= 18),
    Sibyl.map((row) => ({ name: row.name })),
    Sibyl.sortBy((row) => row.name),
  );

  assert.deepEqual(adultsByName(rows).toArray(), [{ name: "Ada" }, { name: "Grace" }]);
});

test("When_ApplyFunctionIsUsed_Expect_SameCompositionAsPipe", () => {
  assert.equal(Sibyl.apply, Sibyl.pipe);

  const result = Sibyl.apply(
    Sibyl.filter((value) => value > 1),
    Sibyl.map((value) => value * 2),
  )([1, 2, 3]);

  assert.deepEqual(result.toArray(), [4, 6]);
});

test("When_TerminalFunctionsReceiveAFlow_Expect_Values", () => {
  const flow = from([{ amount: 10 }, { amount: 5 }, { amount: 20 }]);

  assert.deepEqual(Sibyl.toArray(flow), [{ amount: 10 }, { amount: 5 }, { amount: 20 }]);
  assert.deepEqual(Sibyl.first(flow), { amount: 10 });
  assert.deepEqual(Sibyl.first(flow, (row) => row.amount > 5), { amount: 10 });
  assert.deepEqual(Sibyl.last(flow), { amount: 20 });
  assert.equal(Sibyl.count(flow), 3);
  assert.equal(Sibyl.reduce((total, row) => total + row.amount, 0)(flow), 35);

  const seen = [];
  Sibyl.forEach((row) => seen.push(row.amount))(flow);
  assert.deepEqual(seen, [10, 5, 20]);
});

test("When_FluentApplyReceivesGeneratedFunctions_Expect_SameResultAsMethods", () => {
  const rows = [1, 2, 3, 4];

  const fluent = from(rows)
    .apply(Sibyl.filter((value) => value % 2 === 0))
    .apply(Sibyl.map((value) => value * 10))
    .toArray();

  const direct = Sibyl.filter((value) => value % 2 === 0)(rows)
    .pipe(Sibyl.map((value) => value * 10))
    .toArray();

  assert.deepEqual(fluent, [20, 40]);
  assert.deepEqual(direct, [20, 40]);
});

test("When_TeeFactoryIsAppliedDirectly_Expect_IndependentBranches", () => {
  const [firstBranch, secondBranch] = Sibyl.tee(2)([1, 2, 3]);

  assert.deepEqual(firstBranch.toArray(), [1, 2, 3]);
  assert.deepEqual(secondBranch.toArray(), [1, 2, 3]);
});

test("When_FactoryReceivesNonFunctionSpecifier_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.filter("id"));
  expectTypeError(() => Sibyl.map(null));
  expectTypeError(() => Sibyl.project("id"));
  expectTypeError(() => Sibyl.reduce("sum", 0));
});

test("When_FactoryStepIsAppliedToNonIterable_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.filter((value) => value)(42));
  expectTypeError(() => Sibyl.toArray(42));
  expectTypeError(() => Sibyl.pipe("filter")([1, 2]));
});

test("When_LibraryExposesNoParserOrCompiler_Expect_OnlyFunctions", () => {
  assert.equal(Sibyl.parse, undefined);
  assert.equal(Sibyl.compile, undefined);
  assert.equal(Sibyl.interpret, undefined);
  assert.equal(Sibyl.eval, undefined);
  assert.equal(Sibyl.filter instanceof Function, true);
  assert.equal(Sibyl.pipe instanceof Function, true);
});

// ======================================================================
// distinct()
// ======================================================================

test("When_DistinctReceivesNoSelector_Expect_FirstRowPerValue", () => {
  assert.deepEqual(sibyl([1, 2, 1, 3, 2]).distinct().toArray(), [1, 2, 3]);
});

test("When_DistinctReceivesSelector_Expect_FirstRowPerKey", () => {
  const rows = [
    { type: "a", n: 1 },
    { type: "b", n: 2 },
    { type: "a", n: 3 },
  ];

  assert.deepEqual(sibyl(rows).distinct((row) => row.type).toArray(), [
    { type: "a", n: 1 },
    { type: "b", n: 2 },
  ]);
});

test("When_DistinctFindsObjectKeys_Expect_StructuralUniqueness", () => {
  const rows = [{ a: 1 }, { a: 1 }, { a: 2 }];

  assert.deepEqual(sibyl(rows).distinct().toArray(), [{ a: 1 }, { a: 2 }]);
});

test("When_DistinctReceivesNonFunctionSelector_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).distinct("id"));
});

// ======================================================================
// union() / concat()
// ======================================================================

test("When_UnionReceivesOtherIterables_Expect_Concatenation", () => {
  assert.deepEqual(sibyl([1, 2]).union([3], new Set([4])).toArray(), [1, 2, 3, 4]);
});

test("When_ConcatAliasIsUsed_Expect_SameRows", () => {
  assert.deepEqual(sibyl([1, 2]).concat([3, 4]).toArray(), [1, 2, 3, 4]);
});

test("When_UnionIsLazy_Expect_OtherSourceIsNotReadEarly", () => {
  let reads = 0;

  const other = {
    [Symbol.iterator]: function* () {
      reads += 1;
      yield 99;
    },
  };

  assert.deepEqual(sibyl([1, 2]).union(other).take(2).toArray(), [1, 2]);
  assert.equal(reads, 0);
});

test("When_UnionReceivesNonIterable_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).union(42));
});

// ======================================================================
// intersect() / except()
// ======================================================================

test("When_IntersectReceivesSelector_Expect_RowsWithSharedKeys", () => {
  const left = [{ id: 1 }, { id: 2 }, { id: 1 }];
  const right = [{ id: 1 }];

  assert.deepEqual(sibyl(left).intersect(right, (row) => row.id).toArray(), [
    { id: 1 },
    { id: 1 },
  ]);
});

test("When_IntersectReceivesNoSelector_Expect_PrimitiveOverlap", () => {
  assert.deepEqual(sibyl([1, 2, 2, 3]).intersect([2, 3]).toArray(), [2, 2, 3]);
});

test("When_ExceptReceivesSelector_Expect_RowsWithUnsharedKeys", () => {
  const left = [{ id: 1 }, { id: 2 }, { id: 1 }];
  const right = [{ id: 1 }];

  assert.deepEqual(sibyl(left).except(right, (row) => row.id).toArray(), [{ id: 2 }]);
});

test("When_ExceptReceivesNoSelector_Expect_PrimitiveDifference", () => {
  assert.deepEqual(sibyl([1, 2, 2, 3]).except([2]).toArray(), [1, 3]);
});

test("When_IntersectAndExceptReceiveInvalidSelector_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).intersect([1], "id"));
  expectTypeError(() => sibyl([1]).except([1], "id"));
});

test("When_IntersectOtherIsNotIterable_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).intersect(42));
});

// ======================================================================
// takeWhile() / skipWhile()
// ======================================================================

test("When_TakeWhilePredicateStops_Expect_Prefix", () => {
  assert.deepEqual(sibyl([1, 2, 3, 1]).takeWhile((n) => n < 3).toArray(), [1, 2]);
});

test("When_TakeWhileStopsInfiniteSource_Expect_NoOverconsumption", () => {
  let generated = 0;

  function* numbers() {
    let n = 1;
    while (true) {
      generated += 1;
      yield n++;
    }
  }

  assert.deepEqual(sibyl(numbers()).takeWhile((n) => n < 4).toArray(), [1, 2, 3]);
  assert.equal(generated, 4);
});

test("When_TakeWhilePredicateNeverFails_Expect_AllRows", () => {
  assert.deepEqual(sibyl([1, 2, 3]).takeWhile(() => true).toArray(), [1, 2, 3]);
});

test("When_SkipWhilePredicateStops_Expect_RemainingRows", () => {
  assert.deepEqual(sibyl([1, 2, 3, 1]).skipWhile((n) => n < 3).toArray(), [3, 1]);
});

test("When_SkipWhilePredicateNeverStops_Expect_EmptyResult", () => {
  assert.deepEqual(sibyl([1, 2, 3]).skipWhile(() => true).toArray(), []);
});

test("When_TakeWhileAndSkipWhileReceiveNonFunction_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).takeWhile("positive"));
  expectTypeError(() => sibyl([1]).skipWhile("positive"));
});

// ======================================================================
// rename() / omit()
// ======================================================================

test("When_RenameReceivesMapping_Expect_RenamedColumns", () => {
  const rows = [{ first: "Ada", last: "Lovelace" }];

  assert.deepEqual(sibyl(rows).rename({ first: "name" }).toArray(), [
    { name: "Ada", last: "Lovelace" },
  ]);
});

test("When_RenameMappingCollides_Expect_LastOriginalKeyWins", () => {
  assert.deepEqual(sibyl([{ a: 1, b: 2 }]).rename({ a: "b" }).toArray(), [{ b: 2 }]);
});

test("When_RenameReceivesFunction_Expect_CustomKeys", () => {
  const rows = [{ a: 1, b: 2 }];

  assert.deepEqual(sibyl(rows).rename((key) => key.toUpperCase()).toArray(), [
    { A: 1, B: 2 },
  ]);
});

test("When_RenameReceivesInvalidMapping_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).rename("a"));
});

test("When_RenameIsApplied_Expect_OriginalRowsAreNotMutated", () => {
  const rows = [{ a: 1 }];

  sibyl(rows).rename({ a: "b" }).toArray();

  assert.deepEqual(rows, [{ a: 1 }]);
});

test("When_OmitReceivesFieldNames_Expect_ColumnsRemoved", () => {
  const rows = [{ a: 1, b: 2, c: 3 }];

  assert.deepEqual(sibyl(rows).omit("b", "c").toArray(), [{ a: 1 }]);
});

test("When_OmitReceivesArrayOfFields_Expect_ColumnsRemoved", () => {
  const rows = [{ a: 1, b: 2, c: 3 }];

  assert.deepEqual(sibyl(rows).omit(["b", "c"]).toArray(), [{ a: 1 }]);
});

test("When_OmitReceivesPredicate_Expect_MatchingColumnsRemoved", () => {
  const rows = [{ a: 1, b: 2, c: 3 }];

  assert.deepEqual(
    sibyl(rows).omit((key, value) => key !== "a" && value > 1).toArray(),
    [{ a: 1 }],
  );
});

test("When_OmitReceivesNoFields_Expect_CopyUnchanged", () => {
  const rows = [{ a: 1 }];
  const result = sibyl(rows).omit().toArray();

  assert.deepEqual(result, [{ a: 1 }]);
  assert.equal(result[0] === rows[0], false);
});

test("When_OmitIsApplied_Expect_OriginalRowsAreNotMutated", () => {
  const rows = [{ a: 1, b: 2 }];

  sibyl(rows).omit("b").toArray();

  assert.deepEqual(rows, [{ a: 1, b: 2 }]);
});

// ======================================================================
// dropNulls() / fillNull()
// ======================================================================

test("When_DropNullsReceivesNoSelector_Expect_NullishRowsRemoved", () => {
  assert.deepEqual(from([1, null, 2, undefined, 0, false, ""]).dropNulls().toArray(), [
    1,
    2,
    0,
    false,
    "",
  ]);
});

test("When_DropNullsReceivesSelector_Expect_RowsWithNullishValueRemoved", () => {
  const rows = [{ name: "Ada" }, { name: null }, { name: undefined }, {}];

  assert.deepEqual(
    from(rows).dropNulls((row) => row.name).toArray(),
    [{ name: "Ada" }],
  );
});

test("When_DropNullsReceivesMultipleSelectors_Expect_RowsWithAnyNullishValueRemoved", () => {
  const rows = [
    { a: 1, b: 2 },
    { a: null, b: 2 },
    { a: 1, b: null },
    { a: 1, b: undefined },
  ];

  assert.deepEqual(
    Sibyl.dropNulls((row) => row.a, (row) => row.b)(rows).toArray(),
    [{ a: 1, b: 2 }],
  );
});

test("When_DropNullsSelectorIsNotFunction_Expect_TypeError", () => {
  expectTypeError(() => from([1]).dropNulls("id"));
});

test("When_DropNullsIsCreated_Expect_SourceIsNotConsumedUntilTerminal", () => {
  let reads = 0;

  function* source() {
    reads += 1;
    yield 1;
    reads += 1;
    yield null;
    reads += 1;
    yield 2;
  }

  const flow = from(source()).dropNulls();

  assert.equal(reads, 0);
  assert.deepEqual(flow.toArray(), [1, 2]);
  assert.equal(reads, 3);
});

test("When_FillNullReceivesScalar_Expect_NullishRowsReplaced", () => {
  assert.deepEqual(from([1, null, 2, undefined]).fillNull(0).toArray(), [1, 0, 2, 0]);
});

test("When_FillNullReceivesObjectSpec_Expect_NullishColumnsFilled", () => {
  const rows = [
    { name: null, score: undefined },
    { name: "Ada", score: 5 },
    { name: undefined, score: null, extra: true },
  ];

  assert.deepEqual(from(rows).fillNull({ name: "unknown", score: 0 }).toArray(), [
    { name: "unknown", score: 0 },
    { name: "Ada", score: 5 },
    { name: "unknown", score: 0, extra: true },
  ]);
});

test("When_FillNullDefaultIsFunction_Expect_CalledWithOriginalRow", () => {
  const rows = [
    { qty: 2, total: null },
    { qty: 3, total: 0 },
  ];

  assert.deepEqual(from(rows).fillNull({ total: (row) => row.qty * 10 }).toArray(), [
    { qty: 2, total: 20 },
    { qty: 3, total: 0 },
  ]);
});

test("When_FillNullFindsExistingFalsyValues_Expect_TheyAreKept", () => {
  const rows = [{ a: 0 }, { a: false }, { a: "" }, { a: null }, { a: undefined }];

  assert.deepEqual(from(rows).fillNull({ a: "x" }).toArray(), [
    { a: 0 },
    { a: false },
    { a: "" },
    { a: "x" },
    { a: "x" },
  ]);
});

test("When_FillNullAddsMissingColumns_Expect_DefaultValues", () => {
  assert.deepEqual(from([{ a: 1 }]).fillNull({ b: 2, c: 3 }).toArray(), [
    { a: 1, b: 2, c: 3 },
  ]);
});

test("When_FillNullReceivesInvalidSpec_Expect_TypeError", () => {
  expectTypeError(() => from([1]).fillNull());
  expectTypeError(() => from([1]).fillNull((row) => row));
});

test("When_FillNullIsApplied_Expect_OriginalRowsAreNotMutated", () => {
  const rows = [{ a: null, b: 1 }];
  const result = from(rows).fillNull({ a: 0 }).toArray();

  assert.deepEqual(rows, [{ a: null, b: 1 }]);
  assert.deepEqual(result, [{ a: 0, b: 1 }]);
  assert.equal(result[0] === rows[0], false);
});

test("When_FillNullReceivesObjectSpecOnPrimitiveRows_Expect_RowsUnchanged", () => {
  assert.deepEqual(from([1, null, "a"]).fillNull({ x: 0 }).toArray(), [1, null, "a"]);
});

test("When_DropNullsAndFillNullAreCombined_Expect_CleanedRows", () => {
  const rows = [
    { name: "Ada", score: null },
    { name: null, score: 10 },
    { name: "Linus", score: 5 },
  ];

  const result = from(rows)
    .dropNulls((row) => row.name)
    .fillNull({ score: 0 })
    .toArray();

  assert.deepEqual(result, [
    { name: "Ada", score: 0 },
    { name: "Linus", score: 5 },
  ]);
});

test("When_NullHandlingFactoriesAreAppliedDirectly_Expect_SameResultAsMethods", () => {
  const rows = [
    { a: 1, b: null },
    { a: null, b: 2 },
  ];

  assert.deepEqual(Sibyl.dropNulls((row) => row.a)(rows).toArray(), [{ a: 1, b: null }]);
  assert.deepEqual(Sibyl.fillNull({ b: 0 })(rows).toArray(), [
    { a: 1, b: 0 },
    { a: null, b: 2 },
  ]);
});

// ======================================================================
// tap() / peek()
// ======================================================================

test("When_TapReceivesVisitor_Expect_RowsUnchangedAndVisitedInOrder", () => {
  const seen = [];
  const result = sibyl([1, 2, 3])
    .tap((value) => seen.push(value))
    .toArray();

  assert.deepEqual(result, [1, 2, 3]);
  assert.deepEqual(seen, [1, 2, 3]);
});

test("When_PeekAliasIsUsed_Expect_SameEffectAsTap", () => {
  const seen = [];
  const result = sibyl([1, 2])
    .peek((value) => seen.push(value * 10))
    .toArray();

  assert.deepEqual(result, [1, 2]);
  assert.deepEqual(seen, [10, 20]);
});

test("When_TapIsCreated_Expect_VisitorIsNotCalledUntilTerminal", () => {
  let calls = 0;
  const pipeline = sibyl([1, 2]).tap(() => {
    calls += 1;
  });

  assert.equal(calls, 0);
  pipeline.toArray();
  assert.equal(calls, 2);
});

test("When_TapReceivesNonFunction_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).tap("log"));
});

// ======================================================================
// debug()
// ======================================================================

test("When_DebugIsUsed_Expect_RowsUnchangedAndLoggedInOrder", () => {
  const lines = [];
  const logger = (...args) => lines.push(args);

  const result = sibyl([1, 2, 3]).debug("numbers", logger).toArray();

  assert.deepEqual(result, [1, 2, 3]);
  assert.deepEqual(lines, [
    ["numbers", 1],
    ["numbers", 2],
    ["numbers", 3],
  ]);
});

test("When_DebugHasNoLabel_Expect_DefaultSibylLabel", () => {
  const lines = [];
  const logger = (...args) => lines.push(args);

  sibyl([{ id: 1 }]).debug(undefined, logger).toArray();

  assert.deepEqual(lines, [["sibyl", { id: 1 }]]);
});

test("When_DebugIsCreated_Expect_NothingLoggedUntilTerminal", () => {
  const lines = [];
  const pipeline = sibyl([1, 2]).debug("lazy", (...args) => lines.push(args));

  assert.deepEqual(lines, []);
  pipeline.toArray();
  assert.equal(lines.length, 2);
});

test("When_DebugIsUsedInsidePipe_Expect_ItPassesRowsToTheNextStep", () => {
  const lines = [];
  const result = Sibyl.pipe(
    Sibyl.filter((value) => value % 2 === 0),
    Sibyl.debug("even", (...args) => lines.push(args)),
    Sibyl.map((value) => value * 10),
  )([1, 2, 3, 4]).toArray();

  assert.deepEqual(result, [20, 40]);
  assert.deepEqual(lines, [
    ["even", 2],
    ["even", 4],
  ]);
});

test("When_DebugReceivesNonFunctionLogger_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).debug("x", "console.log"));
});

test("When_DebugIsExported_Expect_SameStepFromSibylAndAliases", () => {
  assert.equal(typeof Sibyl.debug, "function");
  assert.equal(typeof sibyl.debug, "function");
  assert.equal(typeof from.debug, "function");
  assert.equal(Sibyl.debug, from.debug);
});

test("When_DebugIsAppliedWithApply_Expect_LogsAndKeepsRows", () => {
  const lines = [];
  const result = Sibyl.apply(
    Sibyl.debug("apply", (...args) => lines.push(args)),
    Sibyl.map((value) => value * 10),
  )([1, 2]).toArray();

  assert.deepEqual(result, [10, 20]);
  assert.deepEqual(lines, [
    ["apply", 1],
    ["apply", 2],
  ]);
});

test("When_DebugIsStoredAndReused_Expect_ItLogsEverySource", () => {
  const lines = [];
  const trace = Sibyl.debug("reuse", (...args) => lines.push(args));

  trace([1]).toArray();
  trace([2, 3]).toArray();

  assert.deepEqual(lines, [
    ["reuse", 1],
    ["reuse", 2],
    ["reuse", 3],
  ]);
});

test("When_DebugIsConsumedPartially_Expect_OnlyReadRowsAreLogged", () => {
  const lines = [];
  const result = sibyl([1, 2, 3, 4])
    .debug("partial", (...args) => lines.push(args))
    .take(2)
    .toArray();

  assert.deepEqual(result, [1, 2]);
  assert.deepEqual(lines, [
    ["partial", 1],
    ["partial", 2],
  ]);
});

test("When_DebugIsUsedOnAnInfiniteFlow_Expect_OnlyTakenRowsAreLogged", () => {
  const lines = [];
  function* naturals() {
    let value = 0;
    while (true) yield value++;
  }

  const result = sibyl(naturals())
    .debug("infinite", (...args) => lines.push(args))
    .take(3)
    .toArray();

  assert.deepEqual(result, [0, 1, 2]);
  assert.deepEqual(lines, [
    ["infinite", 0],
    ["infinite", 1],
    ["infinite", 2],
  ]);
});

test("When_DebugReceivesEmptyFlow_Expect_NoCalls", () => {
  const lines = [];
  const result = sibyl([]).debug("empty", (...args) => lines.push(args)).toArray();

  assert.deepEqual(result, []);
  assert.deepEqual(lines, []);
});

test("When_DebugUsesDefaultLogger_Expect_ConsoleLogReceivesLabelAndRow", () => {
  const original = console.log;
  const lines = [];
  console.log = (...args) => lines.push(args);

  try {
    sibyl([1, 2]).debug().toArray();
  } finally {
    console.log = original;
  }

  assert.deepEqual(lines, [
    ["sibyl", 1],
    ["sibyl", 2],
  ]);
});

test("When_DebugReceivesComplexRow_Expect_SameObjectIsLoggedAndReturned", () => {
  const row = { id: 1, tags: ["a", "b"], meta: { ok: true }, missing: null };
  const lines = [];
  const result = sibyl([row]).debug("complex", (...args) => lines.push(args)).toArray();

  assert.equal(result[0], row);
  assert.equal(lines[0][1], row);
  assert.deepEqual(lines[0], ["complex", row]);
});

test("When_DebugIsChained_Expect_EachStepLogsInOrder", () => {
  const lines = [];
  const result = sibyl([1])
    .debug("first", (...args) => lines.push(args))
    .debug("second", (...args) => lines.push(args))
    .toArray();

  assert.deepEqual(result, [1]);
  assert.deepEqual(lines, [
    ["first", 1],
    ["second", 1],
  ]);
});

test("When_DebugIsTraversedAgain_Expect_ItLogsAgain", () => {
  const lines = [];
  const flow = sibyl([1, 2]).debug("again", (...args) => lines.push(args));

  flow.toArray();
  flow.toArray();

  assert.equal(lines.length, 4);
});

test("When_DebugLabelIsNotAString_Expect_LabelIsPassedThrough", () => {
  const lines = [];
  sibyl([1]).debug(42, (...args) => lines.push(args)).toArray();

  assert.deepEqual(lines, [[42, 1]]);
});

test("When_DebugReceivesNullLogger_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).debug("x", null));
});

// ======================================================================
// chunk() / batch()
// ======================================================================

test("When_ChunkReceivesSize_Expect_GroupsOfThatSize", () => {
  assert.deepEqual(sibyl([1, 2, 3, 4]).chunk(2).toArray(), [
    [1, 2],
    [3, 4],
  ]);
});

test("When_ChunkLastGroupIsPartial_Expect_PartialChunk", () => {
  assert.deepEqual(sibyl([1, 2, 3, 4, 5]).chunk(2).toArray(), [
    [1, 2],
    [3, 4],
    [5],
  ]);
});

test("When_BatchAliasIsUsed_Expect_SameChunks", () => {
  assert.deepEqual(sibyl([1, 2, 3]).batch(2).toArray(), [[1, 2], [3]]);
});

test("When_ChunkReceivesInvalidSize_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).chunk(0));
  expectTypeError(() => sibyl([1]).chunk(-1));
  expectTypeError(() => sibyl([1]).chunk(1.5));
  expectTypeError(() => sibyl([1]).chunk("2"));
});

// ======================================================================
// New aggregates: countDistinct, median, percentile, stddev, first, last,
// collect, stringAgg
// ======================================================================

test("When_CountDistinctReceivesAccessor_Expect_UniqueNonNullValues", () => {
  assert.equal(Sibyl.countDistinct([{ v: 1 }, { v: 2 }, { v: 1 }, {}], (row) => row.v), 2);
});

test("When_CountDistinctReceivesNoAccessor_Expect_StructuralUniqueness", () => {
  assert.equal(Sibyl.countDistinct([{ a: 1 }, { a: 1 }, { a: 2 }]), 2);
});

test("When_MedianReceivesOddCount_Expect_MiddleValue", () => {
  assert.equal(Sibyl.median([1, 5, 3]), 3);
});

test("When_MedianReceivesEvenCount_Expect_AverageOfMiddleValues", () => {
  assert.equal(Sibyl.median([1, 2, 3, 4]), 2.5);
});

test("When_MedianReceivesNoValues_Expect_Null", () => {
  assert.equal(Sibyl.median([]), null);
  assert.equal(Sibyl.median([{ v: null }, {}], (row) => row.v), null);
});

test("When_MedianIgnoresNullishValues_Expect_MedianOfPresentValues", () => {
  assert.equal(
    Sibyl.median([{ v: 2 }, { v: null }, { v: 4 }, { v: 6 }], (row) => row.v),
    4,
  );
});

test("When_PercentileIsZero_Expect_Minimum", () => {
  assert.equal(Sibyl.percentile([1, 2, 3, 4], 0), 1);
});

test("When_PercentileIsFifty_Expect_Median", () => {
  assert.equal(Sibyl.percentile([1, 2, 3, 4], 50), 2.5);
});

test("When_PercentileIsHundred_Expect_Maximum", () => {
  assert.equal(Sibyl.percentile([1, 2, 3, 4], 100), 4);
});

test("When_PercentileInterpolates_Expect_LinearValue", () => {
  assert.equal(Sibyl.percentile([1, 2, 3, 4], 25), 1.75);
  assert.equal(Sibyl.percentile([1, 2, 3, 4], 75), 3.25);
});

test("When_PercentileIsOutOfRange_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.percentile([1, 2], -1));
  expectTypeError(() => Sibyl.percentile([1, 2], 101));
});

test("When_StddevReceivesValues_Expect_PopulationStandardDeviation", () => {
  assert.equal(Sibyl.stddev([2, 4, 4, 4, 5, 5, 7, 9]), 2);
});

test("When_StddevReceivesNoValues_Expect_Null", () => {
  assert.equal(Sibyl.stddev([]), null);
});

test("When_StddevIgnoresNullishValues_Expect_DeviationOfPresentValues", () => {
  assert.equal(
    Sibyl.stddev([{ v: 2 }, { v: 4 }, { v: null }, { v: 6 }], (row) => row.v),
    Math.sqrt(8 / 3),
  );
});

test("When_FirstAggregateReceivesAccessor_Expect_FirstPresentValue", () => {
  assert.equal(Sibyl.first([{ v: null }, { v: 2 }, { v: 3 }], (row) => row.v), 2);
  assert.equal(Sibyl.first([], (row) => row.v), null);
});

test("When_LastAggregateReceivesAccessor_Expect_LastPresentValue", () => {
  assert.equal(Sibyl.last([{ v: 2 }, { v: 3 }, { v: null }], (row) => row.v), 3);
  assert.equal(Sibyl.last([], (row) => row.v), null);
});

test("When_LastTerminalReceivesPredicate_Expect_LastMatchingRow", () => {
  assert.deepEqual(
    sibyl([{ v: 1 }, { v: 2 }, { v: 3 }]).last((row) => row.v < 3),
    { v: 2 },
  );
});

test("When_CollectReceivesAccessor_Expect_AllValuesIncludingNullish", () => {
  assert.deepEqual(
    Sibyl.collect([{ v: 1 }, { v: null }, { v: 2 }], (row) => row.v),
    [1, null, 2],
  );
  assert.deepEqual(Sibyl.collect([1, 2]), [1, 2]);
});

test("When_StringAggReceivesAccessorAndSeparator_Expect_JoinedValues", () => {
  assert.equal(
    Sibyl.stringAgg([{ v: "a" }, { v: "b" }, { v: null }], (row) => row.v, "-"),
    "a-b",
  );
});

test("When_StringAggReceivesOnlySeparator_Expect_JoinedRows", () => {
  assert.equal(Sibyl.stringAgg(["a", "b"], "|"), "a|b");
});

test("When_StringAggReceivesNoRows_Expect_EmptyString", () => {
  assert.equal(Sibyl.stringAgg([]), "");
});

test("When_StringAggReceivesInvalidAccessor_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.stringAgg([1], 42));
});

test("When_GroupUsesNewAggregates_Expect_AllMetrics", () => {
  const rows = [
    { team: "a", name: "Ada", score: 10 },
    { team: "a", name: "Alan", score: 20 },
    { team: "b", name: "Grace", score: 30 },
  ];

  const result = sibyl(rows)
    .group((row) => ({ team: row.team }), {
      n: (group) => Sibyl.countDistinct(group, (row) => row.name),
      first: (group) => Sibyl.first(group, (row) => row.name),
      last: (group) => Sibyl.last(group, (row) => row.name),
      median: (group) => Sibyl.median(group, (row) => row.score),
      stddev: (group) => Sibyl.stddev(group, (row) => row.score),
      names: (group) => Sibyl.collect(group, (row) => row.name),
      joined: (group) => Sibyl.stringAgg(group, (row) => row.name, "|"),
    })
    .toArray();

  assert.deepEqual(result, [
    {
      team: "a",
      n: 2,
      first: "Ada",
      last: "Alan",
      median: 15,
      stddev: 5,
      names: ["Ada", "Alan"],
      joined: "Ada|Alan",
    },
    {
      team: "b",
      n: 1,
      first: "Grace",
      last: "Grace",
      median: 30,
      stddev: 0,
      names: ["Grace"],
      joined: "Grace",
    },
  ]);
});

test("When_PivotUsesMedianAggregation_Expect_CellMedian", () => {
  assert.deepEqual(
    sibyl(sales)
      .pivot(
        (row) => ({ region: row.region }),
        (row) => row.quarter,
        (row) => row.amount,
        "median",
      )
      .toArray(),
    [
      { region: "north", Q1: 10, Q2: 20 },
      { region: "south", Q1: 6, Q2: null },
    ],
  );
});

// ======================================================================
// Complete joins: right, full, cross, semi, anti, hash join and composite keys
// ======================================================================

test("When_JoinKindIsRight_Expect_UnmatchedRightRowsKept", () => {
  const left = [{ id: 1, l: "a" }, { id: 2, l: "b" }];
  const right = [{ id: 1, r: "x" }, { id: 3, r: "z" }];

  assert.deepEqual(
    sibyl(left).join(right, (l, r) => l.id === r.id, "right").toArray(),
    [
      { id: 1, l: "a", r: "x" },
      { id: 3, r: "z" },
    ],
  );
});

test("When_JoinKindIsFull_Expect_BothUnmatchedSidesKept", () => {
  const left = [{ id: 1, l: "a" }, { id: 2, l: "b" }];
  const right = [{ id: 1, r: "x" }, { id: 3, r: "z" }];

  assert.deepEqual(
    sibyl(left).join(right, (l, r) => l.id === r.id, "full").toArray(),
    [
      { id: 1, l: "a", r: "x" },
      { id: 2, l: "b" },
      { id: 3, r: "z" },
    ],
  );
});

test("When_JoinKindIsSemi_Expect_LeftRowsWithMatchOnce", () => {
  const left = [{ id: 1, l: "a" }, { id: 2, l: "b" }, { id: 3, l: "c" }];
  const right = [{ id: 1 }, { id: 3 }, { id: 3 }];

  assert.deepEqual(
    sibyl(left).join(right, (l, r) => l.id === r.id, "semi").toArray(),
    [
      { id: 1, l: "a" },
      { id: 3, l: "c" },
    ],
  );
});

test("When_JoinKindIsAnti_Expect_LeftRowsWithoutMatch", () => {
  const left = [{ id: 1, l: "a" }, { id: 2, l: "b" }, { id: 3, l: "c" }];
  const right = [{ id: 1 }, { id: 3 }];

  assert.deepEqual(
    sibyl(left).join(right, (l, r) => l.id === r.id, "anti").toArray(),
    [{ id: 2, l: "b" }],
  );
});

test("When_CrossJoinReceivesAnotherSource_Expect_CartesianProduct", () => {
  assert.deepEqual(
    sibyl([{ a: 1 }, { a: 2 }]).crossJoin([{ b: "x" }, { b: "y" }]).toArray(),
    [
      { a: 1, b: "x" },
      { a: 1, b: "y" },
      { a: 2, b: "x" },
      { a: 2, b: "y" },
    ],
  );
});

test("When_JoinReceivesUnknownKind_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).join([1], () => true, "outer"));
});

test("When_JoinByReceivesKeyFunctions_Expect_HashJoin", () => {
  const left = [{ id: 1, l: "a" }, { id: 2, l: "b" }];
  const right = [{ id: 2, r: "y" }, { id: 3, r: "z" }];

  assert.deepEqual(sibyl(left).joinBy(right, (l) => l.id, (r) => r.id).toArray(), [
    { id: 2, l: "b", r: "y" },
  ]);
});

test("When_JoinByUsesCompositeKeys_Expect_Match", () => {
  const left = [
    { a: 1, b: 2, v: "L1" },
    { a: 1, b: 3, v: "L2" },
  ];
  const right = [{ x: 1, y: 2, v: "R" }];

  assert.deepEqual(
    sibyl(left)
      .joinBy(right, (l) => [l.a, l.b], (r) => [r.x, r.y])
      .toArray(),
    [{ a: 1, b: 2, v: "R", x: 1, y: 2 }],
  );
});

test("When_JoinReceivesObjectKeyForm_Expect_HashJoin", () => {
  const left = [{ id: 1, l: "a" }];
  const right = [{ id: 1, r: "x" }];

  assert.deepEqual(
    sibyl(left)
      .join(right, { left: (l) => l.id, right: (r) => r.id })
      .toArray(),
    [{ id: 1, l: "a", r: "x" }],
  );
});

test("When_JoinObjectFormUsesCompositeKeys_Expect_HashJoin", () => {
  const left = [{ region: "north", year: 2024, name: "Ada" }];
  const right = [{ region: "north", year: 2024, manager: "Grace" }];

  assert.deepEqual(
    sibyl(left)
      .join(right, {
        left: (l) => [l.region, l.year],
        right: (r) => [r.region, r.year],
      })
      .toArray(),
    [{ region: "north", year: 2024, name: "Ada", manager: "Grace" }],
  );
});

test("When_HashJoinIsUsed_Expect_KeyFunctionCalledOncePerRow", () => {
  let leftCalls = 0;
  let rightCalls = 0;

  const left = Array.from({ length: 50 }, (_, index) => ({ id: index }));
  const right = Array.from({ length: 50 }, (_, index) => ({ id: index }));

  const result = sibyl(left)
    .joinBy(
      right,
      (l) => {
        leftCalls += 1;
        return l.id;
      },
      (r) => {
        rightCalls += 1;
        return r.id;
      },
    )
    .toArray();

  assert.equal(leftCalls, 50);
  assert.equal(rightCalls, 50);
  assert.equal(result.length, 50);
});

test("When_HashJoinRightSideHasMultipleMatches_Expect_OneRowPerMatch", () => {
  const left = [{ k: 1, l: "L" }];
  const right = [{ k: 1, r: "R1" }, { k: 1, r: "R2" }];

  assert.deepEqual(sibyl(left).joinBy(right, (l) => l.k, (r) => r.k).toArray(), [
    { k: 1, l: "L", r: "R1" },
    { k: 1, l: "L", r: "R2" },
  ]);
});

test("When_HashJoinKindIsFull_Expect_UnmatchedBothSides", () => {
  const left = [{ id: 1 }, { id: 2 }];
  const right = [{ id: 2 }, { id: 3 }];

  assert.deepEqual(
    sibyl(left).joinBy(right, (l) => l.id, (r) => r.id, "full").toArray(),
    [{ id: 1 }, { id: 2 }, { id: 3 }],
  );
});

test("When_JoinObjectFormIsMalformed_Expect_TypeError", () => {
  expectTypeError(() => sibyl([1]).join([1], { left: "id" }));
});

// ======================================================================
// Code samples: full examples from ejemplos.md
//
// One test per console-ready example. The fixtures keep the same shape as
// the examples but use English names, matching the rest of the suite.
// ======================================================================

codeSampleTest("When_Example01BasicPipeline_Expect_FilteredAndProjectedRows", () => {
  const sales = [
    { category: "Electronics", amount: 100 },
    { category: "Home", amount: 40 },
    { category: "Electronics", amount: 60 },
  ];

  const result = from(sales)
    .filter((sale) => sale.category === "Electronics")
    .derive((sale) => ({ withVat: sale.amount + 21 }))
    .project({ category: (sale) => sale.category, withVat: (sale) => sale.withVat })
    .take(2)
    .toArray();

  assert.deepEqual(result, [
    { category: "Electronics", withVat: 121 },
    { category: "Electronics", withVat: 81 },
  ]);
});

codeSampleTest("When_Example02SingleExpression_Expect_DoubledValues", () => {
  assert.deepEqual(
    from([1, 2, 3])
      .map((n) => n * 2)
      .toArray(),
    [2, 4, 6],
  );
});

codeSampleTest("When_Example03InfiniteSource_Expect_OnlyNeededRowsAreGenerated", () => {
  let generated = 0;

  function* infiniteNumbers() {
    let n = 1;

    while (true) {
      generated += 1;
      yield { id: n, value: n++ };
    }
  }

  const out = from(infiniteNumbers())
    .filter((row) => row.id % 2 === 0)
    .derive((row) => ({ label: "Item #" + row.id }))
    .take(2)
    .toArray();

  assert.deepEqual(
    { generated, out },
    {
      generated: 4,
      out: [
        { id: 2, value: 2, label: "Item #2" },
        { id: 4, value: 4, label: "Item #4" },
      ],
    },
  );
});

codeSampleTest("When_Example04NestedArrays_Expect_FlattenedRows", () => {
  const orders = [
    { id: 1, order: { lines: [{ sku: "A" }, { sku: "B" }] } },
    { id: 2, order: { lines: [{ sku: "C" }] } },
    { id: 3, order: null },
  ];

  assert.deepEqual(
    from(orders)
      .unnest((order) => order.order?.lines)
      .toArray(),
    [{ sku: "A" }, { sku: "B" }, { sku: "C" }],
  );
});

codeSampleTest("When_Example05Map_Expect_ReshapedRows", () => {
  const rows = [
    { first: "Ada", last: "Lovelace" },
    { first: "Alan", last: "Turing" },
  ];

  const result = from(rows)
    .map((row) => ({
      full: row.first + " " + row.last,
      initials: row.first[0] + row.last[0],
    }))
    .toArray();

  assert.deepEqual(result, [
    { full: "Ada Lovelace", initials: "AL" },
    { full: "Alan Turing", initials: "AT" },
  ]);
});

codeSampleTest("When_Example06NestedData_Expect_OptionalChainingFallback", () => {
  const rows = [{ user: { address: { city: "Madrid" } } }, { user: null }];

  const result = from(rows)
    .derive((row) => ({ city: row.user?.address?.city ?? "unknown" }))
    .toArray();

  assert.deepEqual(result, [
    { user: { address: { city: "Madrid" } }, city: "Madrid" },
    { user: null, city: "unknown" },
  ]);
});

codeSampleTest("When_Example07Group_Expect_AggregatedGroups", () => {
  const sales = [
    { region: "north", amount: 10 },
    { region: "north", amount: 20 },
    { region: "south", amount: 5 },
  ];

  const result = from(sales)
    .group((sale) => ({ region: sale.region }), {
      n: count,
      total: (rows) => sum(rows, (row) => row.amount),
      average: (rows) => avg(rows, (row) => row.amount),
    })
    .toArray();

  assert.deepEqual(result, [
    { region: "north", n: 2, total: 30, average: 15 },
    { region: "south", n: 1, total: 5, average: 5 },
  ]);
});

codeSampleTest("When_Example08Aggregates_Expect_AllMetrics", () => {
  const rows = [
    { team: "a", name: "Ada", score: 10 },
    { team: "a", name: "Alan", score: 20 },
    { team: "a", name: "Ada", score: 30 },
  ];

  const result = {
    distinctNames: Sibyl.countDistinct(rows, (row) => row.name),
    median: Sibyl.median(rows, (row) => row.score),
    p90: Sibyl.percentile(rows, 90, (row) => row.score),
    stddev: Sibyl.stddev(rows, (row) => row.score),
    names: Sibyl.collect(rows, (row) => row.name),
    joined: Sibyl.stringAgg(rows, (row) => row.name, "|"),
    first: Sibyl.first(rows, (row) => row.name),
    last: Sibyl.last(rows, (row) => row.name),
  };

  assert.deepEqual(result, {
    distinctNames: 2,
    median: 20,
    p90: 28,
    stddev: Math.sqrt(200 / 3),
    names: ["Ada", "Alan", "Ada"],
    joined: "Ada|Alan|Ada",
    first: "Ada",
    last: "Ada",
  });
});

codeSampleTest("When_Example09Sort_Expect_BothOrders", () => {
  const people = [
    { name: "Ada", age: 36 },
    { name: "Linus", age: 17 },
    { name: "Grace", age: 65 },
  ];

  const result = {
    byAgeDesc: from(people)
      .sortBy((person) => person.age, "desc")
      .map((person) => person.name)
      .toArray(),
    custom: from(people)
      .sort((a, b) => a.age - b.age)
      .map((person) => person.name)
      .toArray(),
  };

  assert.deepEqual(result, {
    byAgeDesc: ["Grace", "Ada", "Linus"],
    custom: ["Linus", "Ada", "Grace"],
  });
});

codeSampleTest("When_Example10Pivot_Expect_QuarterColumns", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q2", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
    { region: "south", quarter: "Q1", amount: 7 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "sum",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 10, Q2: 20 },
    { region: "south", Q1: 12, Q2: null },
  ]);
});

codeSampleTest("When_Example11SetOperators_Expect_SetSemantics", () => {
  const left = [{ id: 1 }, { id: 2 }, { id: 1 }];
  const right = [{ id: 1 }];

  const result = {
    distinct: from(left).distinct((row) => row.id).toArray(),
    union: from([1, 2]).union([2, 3]).toArray(),
    intersect: from(left).intersect(right, (row) => row.id).toArray(),
    except: from(left).except(right, (row) => row.id).toArray(),
  };

  assert.deepEqual(result, {
    distinct: [{ id: 1 }, { id: 2 }],
    union: [1, 2, 2, 3],
    intersect: [{ id: 1 }, { id: 1 }],
    except: [{ id: 2 }],
  });
});

codeSampleTest("When_Example12WindowOperators_Expect_PrefixRestChunksAndTap", () => {
  const seen = [];
  const values = from([1, 2, 3, 4, 5]);

  const result = {
    prefix: values.takeWhile((n) => n < 4).toArray(),
    rest: values.skipWhile((n) => n < 4).toArray(),
    rows: values.tap((n) => seen.push(n)).toArray(),
    chunks: values.chunk(2).toArray(),
    seen,
  };

  assert.deepEqual(result, {
    prefix: [1, 2, 3],
    rest: [4, 5],
    rows: [1, 2, 3, 4, 5],
    chunks: [[1, 2], [3, 4], [5]],
    seen: [1, 2, 3, 4, 5],
  });
});

codeSampleTest("When_Example13RenameOmit_Expect_RenamedAndOmittedColumns", () => {
  const rows = [{ first: "Ada", last: "Lovelace", age: 36 }];

  const result = {
    renamed: from(rows).rename({ first: "firstName", last: "lastName" }).toArray(),
    omitted: from(rows).omit("age").toArray(),
  };

  assert.deepEqual(result, {
    renamed: [{ firstName: "Ada", lastName: "Lovelace", age: 36 }],
    omitted: [{ first: "Ada", last: "Lovelace" }],
  });
});

codeSampleTest("When_Example14Join_Expect_EnrichedRows", () => {
  const employees = [
    { id: 1, name: "Ada" },
    { id: 2, name: "Linus" },
  ];
  const teams = [
    { ownerId: 1, team: "core" },
    { ownerId: 2, team: "runtime" },
  ];

  const result = from(employees)
    .join(teams, (employee, team) => employee.id === team.ownerId)
    .map((row) => ({ name: row.name, team: row.team }))
    .toArray();

  assert.deepEqual(result, [
    { name: "Ada", team: "core" },
    { name: "Linus", team: "runtime" },
  ]);
});

codeSampleTest("When_Example15JoinKinds_Expect_FullSemiAntiHashAndCross", () => {
  const left = [
    { region: "north", year: 2024, name: "Ada" },
    { region: "north", year: 2025, name: "Linus" },
  ];
  const right = [
    { region: "north", year: 2024, manager: "Grace" },
    { region: "south", year: 2025, manager: "Alan" },
  ];
  const on = (l, r) => l.region === r.region && l.year === r.year;

  const result = {
    full: from(left).join(right, on, "full").toArray(),
    semi: from(left).join(right, on, "semi").toArray(),
    anti: from(left).join(right, on, "anti").toArray(),
    hash: from(left)
      .joinBy(right, (l) => [l.region, l.year], (r) => [r.region, r.year])
      .toArray(),
    cross: from([{ a: 1 }, { a: 2 }]).crossJoin([{ b: "x" }]).toArray(),
  };

  assert.deepEqual(result, {
    full: [
      { region: "north", year: 2024, name: "Ada", manager: "Grace" },
      { region: "north", year: 2025, name: "Linus" },
      { region: "south", year: 2025, manager: "Alan" },
    ],
    semi: [{ region: "north", year: 2024, name: "Ada" }],
    anti: [{ region: "north", year: 2025, name: "Linus" }],
    hash: [{ region: "north", year: 2024, name: "Ada", manager: "Grace" }],
    cross: [
      { a: 1, b: "x" },
      { a: 2, b: "x" },
    ],
  });
});

codeSampleTest("When_Example16TeeSelfJoin_Expect_ManagerNames", () => {
  const people = [
    { id: 1, name: "Ada", managerId: null },
    { id: 2, name: "Linus", managerId: 1 },
    { id: 3, name: "Grace", managerId: 1 },
  ];

  const [employees, managers] = from(people).tee(2);

  const result = employees
    .join(
      managers.project({
        managerId: (person) => person.id,
        manager: (person) => person.name,
      }),
      (employee, manager) => employee.managerId === manager.managerId,
      "left",
    )
    .project({ name: (row) => row.name, manager: (row) => row.manager })
    .toArray();

  assert.deepEqual(result, [
    { name: "Ada" },
    { name: "Linus", manager: "Ada" },
    { name: "Grace", manager: "Ada" },
  ]);
});

codeSampleTest("When_Example17UserPipes_Expect_AdultsOnly", () => {
  const onlyAdults = (flow) => flow.filter((person) => person.age >= 18);
  const names = (flow) => flow.project({ name: (person) => person.name });

  const people = [
    { name: "Ada", age: 36 },
    { name: "Linus", age: 17 },
  ];

  assert.deepEqual(from(people).pipe(onlyAdults, names).toArray(), [{ name: "Ada" }]);
});

codeSampleTest("When_Example17UserPipesWithMap_Expect_ElectronicsWithVat", () => {
  const onlyElectronics = (flow) => flow.filter((sale) => sale.category === "Electronics");
  const withVat = (sale) => ({ ...sale, withVat: sale.amount + 21 });

  const sales = [
    { category: "Electronics", amount: 100 },
    { category: "Home", amount: 40 },
    { category: "Electronics", amount: 60 },
  ];

  const result = from(sales).pipe(onlyElectronics).map(withVat).toArray();

  assert.deepEqual(result, [
    { category: "Electronics", amount: 100, withVat: 121 },
    { category: "Electronics", amount: 60, withVat: 81 },
  ]);
});

codeSampleTest("When_Example18GeneratedFunctions_Expect_AppliedPipeline", () => {
  const onlyEven = Sibyl.filter((n) => n % 2 === 0);
  const double = Sibyl.map((n) => n * 2);
  const firstTwo = Sibyl.take(2);

  const result = from([1, 2, 3, 4, 5, 6]).apply(onlyEven, double, firstTwo).toArray();

  assert.deepEqual(result, [4, 8]);
});

codeSampleTest("When_Example19SibylPipe_Expect_ReusableQuery", () => {
  const adultsByName = Sibyl.pipe(
    Sibyl.filter((person) => person.age >= 18),
    Sibyl.map((person) => ({ name: person.name })),
    Sibyl.sortBy((person) => person.name),
  );

  const people = [
    { name: "Linus", age: 17 },
    { name: "Ada", age: 36 },
    { name: "Grace", age: 65 },
  ];

  assert.deepEqual(adultsByName(people).toArray(), [{ name: "Ada" }, { name: "Grace" }]);
});

codeSampleTest("When_Example20TerminalFunctions_Expect_AllTerminals", () => {
  const rows = [{ amount: 10 }, { amount: 5 }, { amount: 20 }];
  const flow = from(rows);

  const result = {
    array: Sibyl.toArray(flow.filter((row) => row.amount > 5)),
    first: Sibyl.first(flow),
    last: Sibyl.last(flow),
    count: Sibyl.count(flow),
    total: Sibyl.reduce((total, row) => total + row.amount, 0)(flow),
  };

  assert.deepEqual(result, {
    array: [{ amount: 10 }, { amount: 20 }],
    first: { amount: 10 },
    last: { amount: 20 },
    count: 3,
    total: 35,
  });
});

codeSampleTest("When_Example21ReusableFlow_Expect_RepeatedTraversal", () => {
  const base = from([
    { name: "Ada", age: 36 },
    { name: "Linus", age: 17 },
    { name: "Grace", age: 65 },
  ]).filter((person) => person.age >= 18);

  const result = {
    names: base.project({ name: (person) => person.name }).toArray(),
    count: base.count(),
  };

  assert.deepEqual(result, {
    names: [{ name: "Ada" }, { name: "Grace" }],
    count: 2,
  });
});

codeSampleTest("When_Example22IterableInterop_Expect_AllForms", () => {
  const flow = from([1, 2, 3]).map((n) => n * 2);
  const forOf = [];

  for (const n of flow) forOf.push(n);

  const result = { spread: [...flow], arrayFrom: Array.from(flow), forOf };

  assert.deepEqual(result, {
    spread: [2, 4, 6],
    arrayFrom: [2, 4, 6],
    forOf: [2, 4, 6],
  });
});

codeSampleTest("When_Example23CompleteQuery_Expect_TopCustomer", () => {
  const sales = [
    { customerId: 1, category: "Electronics", date: "2025-01-10", amount: 100 },
    { customerId: 1, category: "Electronics", date: "2025-02-05", amount: 200 },
    { customerId: 1, category: "Electronics", date: "2025-03-01", amount: 50 },
    { customerId: 1, category: "Electronics", date: "2025-03-15", amount: 150 },
    { customerId: 2, category: "Electronics", date: "2025-01-20", amount: 300 },
    { customerId: 2, category: "Home", date: "2025-02-10", amount: 999 },
  ];
  const customers = [
    { id: 1, name: "Ada" },
    { id: 2, name: "Linus" },
  ];

  const result = from(sales)
    .filter((sale) => sale.category === "Electronics" && sale.date >= "2025-01-01")
    .join(customers, (sale, customer) => sale.customerId === customer.id)
    .group(
      (row) => ({ customerId: row.customerId, name: row.name }),
      (rows) => ({
        purchaseCount: count(rows),
        averageTicket: avg(rows, (row) => row.amount),
      }),
    )
    .filter((group) => group.purchaseCount > 3)
    .select({
      name: (group) => group.name,
      purchaseCount: (group) => group.purchaseCount,
      averageTicket: (group) => group.averageTicket,
    })
    .sortBy((group) => group.averageTicket, "desc")
    .take(5)
    .toArray();

  assert.deepEqual(result, [{ name: "Ada", purchaseCount: 4, averageTicket: 125 }]);
});

codeSampleTest("When_Example24StringPath_Expect_TypeErrorWithMessage", () => {
  let thrown;

  try {
    from([{ id: 1 }]).project("id");
  } catch (error) {
    thrown = error;
  }

  assert.equal(thrown instanceof TypeError, true);
  assert.equal(thrown.name, "TypeError");
  assert.equal(
    thrown.message,
    "project() only accepts functions or { alias: fn } objects; got string. String paths are not translated.",
  );
});

// ======================================================================
// Code samples: README snippets, aliases and API variants
//
// Each test is a small, documentation-shaped case. Together with the full
// examples above, this category exercises every public entry point of the
// library, its aliases, the join and pivot variants, and the documented
// error cases.
// ======================================================================

codeSampleTest("When_CodeSampleReadmeOneLiner_Expect_DoubledValues", () => {
  assert.deepEqual(
    from([1, 2, 3])
      .map((n) => n * 2)
      .toArray(),
    [2, 4, 6],
  );
});

codeSampleTest("When_CodeSampleReadmeNamespaceAliases_Expect_SameFunctions", () => {
  assert.equal(Sibyl.from, from);
  assert.equal(sibyl, from);
  assert.equal(sibyl.filter, Sibyl.filter);
  assert.equal(typeof from.filter, "function");
});

codeSampleTest("When_CodeSampleReadmeFluidPipeline_Expect_RankedTotals", () => {
  const sales = [
    { category: "Electronics", amount: 100 },
    { category: "Electronics", amount: 50 },
    { category: "Home", amount: 200 },
    { category: "Electronics", amount: 30 },
  ];

  const result = from(sales)
    .filter((sale) => sale.category === "Electronics")
    .derive((sale) => ({ withVat: sale.amount * 1.21 }))
    .group(
      (sale) => ({ category: sale.category }),
      { total: (rows) => sum(rows, (row) => row.withVat) },
    )
    .sortBy((group) => group.total, "desc")
    .take(5)
    .toArray();

  assert.deepEqual(result, [{ category: "Electronics", total: 217.8 }]);
});

codeSampleTest("When_CodeSampleReadmeAggregates_Expect_AllResults", () => {
  const rows = [
    { amount: 10, clientId: 1, name: "Ada" },
    { amount: 20, clientId: 2, name: "Alan" },
    { amount: 30, clientId: 1, name: "Ada" },
    { amount: null, clientId: null, name: null },
  ];

  const result = {
    sum: Sibyl.sum(rows, (row) => row.amount),
    distinctClients: Sibyl.countDistinct(rows, (row) => row.clientId),
    median: Sibyl.median(rows, (row) => row.amount),
    p90: Sibyl.percentile(rows, 90, (row) => row.amount),
    stddev: Sibyl.stddev(rows, (row) => row.amount),
    names: Sibyl.collect(rows, (row) => row.name),
    joined: Sibyl.stringAgg(rows, (row) => row.name, ", "),
  };

  assert.deepEqual(result, {
    sum: 60,
    distinctClients: 2,
    median: 20,
    p90: 28,
    stddev: Math.sqrt(200 / 3),
    names: ["Ada", "Alan", "Ada", null],
    joined: "Ada, Alan, Ada",
  });
});

codeSampleTest("When_CodeSampleMin_Expect_SmallestValue", () => {
  const rows = [{ amount: 10 }, { amount: 5 }, { amount: 20 }];

  assert.equal(Sibyl.min(rows, (row) => row.amount), 5);
});

codeSampleTest("When_CodeSampleMax_Expect_LargestValue", () => {
  const rows = [{ amount: 10 }, { amount: 5 }, { amount: 20 }];

  assert.equal(Sibyl.max(rows, (row) => row.amount), 20);
});

codeSampleTest("When_CodeSampleReadmeGeneratedFunctions_Expect_ReuseAcrossSources", () => {
  const onlyActive = Sibyl.filter((row) => row.active);
  const topTwo = Sibyl.take(2);

  const first = from([
    { active: true, id: 1 },
    { active: false, id: 2 },
    { active: true, id: 3 },
  ])
    .apply(onlyActive, topTwo)
    .toArray();

  const second = from([
    { active: true, id: 4 },
    { active: false, id: 5 },
  ])
    .apply(onlyActive)
    .toArray();

  assert.deepEqual(first, [
    { active: true, id: 1 },
    { active: true, id: 3 },
  ]);
  assert.deepEqual(second, [{ active: true, id: 4 }]);
});

codeSampleTest("When_CodeSampleReadmeSibylPipe_Expect_ReusableQuery", () => {
  const adultsByName = Sibyl.pipe(
    Sibyl.filter((person) => person.age >= 18),
    Sibyl.map((person) => ({ name: person.name })),
    Sibyl.sortBy((person) => person.name),
  );

  const people = [
    { name: "Linus", age: 17 },
    { name: "Ada", age: 36 },
    { name: "Grace", age: 65 },
  ];

  assert.deepEqual(adultsByName(people).toArray(), [{ name: "Ada" }, { name: "Grace" }]);
});

codeSampleTest("When_CodeSampleReadmeDirectFactoryApplication_Expect_EvenValues", () => {
  const onlyEven = Sibyl.filter((n) => n % 2 === 0);

  assert.deepEqual(onlyEven([1, 2, 3, 4]).toArray(), [2, 4]);
});

codeSampleTest("When_CodeSampleReadmeTerminalFunctions_Expect_AllValues", () => {
  const flow = from([{ amount: 10 }, { amount: 5 }, { amount: 20 }]);

  const result = {
    array: Sibyl.toArray(flow),
    first: Sibyl.first(flow, (row) => row.amount > 5),
    last: Sibyl.last(flow),
    count: Sibyl.count(flow),
    total: Sibyl.reduce((total, row) => total + row.amount, 0)(flow),
  };

  assert.deepEqual(result, {
    array: [{ amount: 10 }, { amount: 5 }, { amount: 20 }],
    first: { amount: 10 },
    last: { amount: 20 },
    count: 3,
    total: 35,
  });
});

codeSampleTest("When_CodeSampleEntryPoints_Expect_SameRows", () => {
  assert.deepEqual(from([1, 2]).toArray(), [1, 2]);
  assert.deepEqual(sibyl([1, 2]).toArray(), [1, 2]);
  assert.deepEqual(Sibyl.from([1, 2]).toArray(), [1, 2]);
});

codeSampleTest("When_CodeSampleGlobalAliases_Expect_Available", () => {
  const names = [
    "count",
    "sum",
    "avg",
    "min",
    "max",
    "countDistinct",
    "median",
    "percentile",
    "stddev",
    "collect",
    "stringAgg",
    "first",
    "last",
    "coalesce",
    "Flow",
  ];

  for (const name of names) {
    assert.equal(typeof globalThis[name], "function", `Expected global ${name}`);
  }

  assert.equal(/^\d+\.\d+\.\d+$/.test(Sibyl.version), true);
});

codeSampleTest("When_CodeSampleFlowConstructor_Expect_FrozenIterable", () => {
  const flow = new Sibyl.Flow([1, 2, 3]);

  assert.equal(Object.isFrozen(flow), true);
  assert.equal(flow instanceof Sibyl.Flow, true);
  assert.deepEqual(flow.toArray(), [1, 2, 3]);
});

codeSampleTest("When_CodeSampleFromAcceptsIterables_Expect_Rows", () => {
  function* numbers() {
    yield 1;
    yield 2;
  }

  assert.deepEqual(from(new Set([1, 2])).toArray(), [1, 2]);
  assert.deepEqual(from("ab").toArray(), ["a", "b"]);
  assert.deepEqual(from(numbers()).toArray(), [1, 2]);
});

codeSampleTest("When_CodeSampleFlatMap_Expect_ExpandedRows", () => {
  const result = from([{ items: [1, 2] }, { items: [3] }])
    .flatMap((row) => row.items)
    .toArray();

  assert.deepEqual(result, [1, 2, 3]);
});

codeSampleTest("When_CodeSampleExplodeAlias_Expect_ExpandedRows", () => {
  const result = from([{ items: [1, 2] }, { items: [3] }])
    .explode((row) => row.items)
    .toArray();

  assert.deepEqual(result, [1, 2, 3]);
});

codeSampleTest("When_CodeSampleConcatAlias_Expect_Concatenation", () => {
  assert.deepEqual(from([1]).concat([2], [3]).toArray(), [1, 2, 3]);
});

codeSampleTest("When_CodeSamplePeekAlias_Expect_SameEffectAsTap", () => {
  const seen = [];
  const result = from([1, 2]).peek((n) => seen.push(n)).toArray();

  assert.deepEqual(result, [1, 2]);
  assert.deepEqual(seen, [1, 2]);
});

codeSampleTest("When_CodeSampleBatchAlias_Expect_SameChunksAsChunk", () => {
  assert.deepEqual(
    from([1, 2, 3, 4, 5])
      .batch(2)
      .toArray(),
    [[1, 2], [3, 4], [5]],
  );
});

codeSampleTest("When_CodeSampleAggregateAlias_Expect_SameGroupsAsGroup", () => {
  const result = from([{ type: "a" }, { type: "a" }, { type: "b" }])
    .aggregate((row) => ({ type: row.type }), { n: count })
    .toArray();

  assert.deepEqual(result, [
    { type: "a", n: 2 },
    { type: "b", n: 1 },
  ]);
});

codeSampleTest("When_CodeSampleSelectAlias_Expect_SameColumnsAsProject", () => {
  const result = from([{ a: 1, b: 2 }])
    .select({ a: (row) => row.a })
    .toArray();

  assert.deepEqual(result, [{ a: 1 }]);
});

codeSampleTest("When_CodeSampleDropAlias_Expect_SameRowsAsSkip", () => {
  assert.deepEqual(from([1, 2, 3]).drop(1).toArray(), [2, 3]);
});

codeSampleTest("When_CodeSampleUseAlias_Expect_TransformedFlow", () => {
  const result = from([1, 2, 3])
    .use((flow) => flow.take(1))
    .toArray();

  assert.deepEqual(result, [1]);
});

codeSampleTest("When_CodeSampleTeeFactory_Expect_IndependentBranches", () => {
  const [left, right] = Sibyl.tee(2)([1, 2, 3]);

  assert.deepEqual(left.toArray(), [1, 2, 3]);
  assert.deepEqual(right.toArray(), [1, 2, 3]);
});

codeSampleTest("When_CodeSampleApplyFactory_Expect_ComposedFlow", () => {
  const result = Sibyl.apply(Sibyl.map((n) => n * 2))([1, 2, 3]);

  assert.deepEqual(result.toArray(), [2, 4, 6]);
});

codeSampleTest("When_CodeSampleDistinctWithoutSelector_Expect_PrimitiveUniqueness", () => {
  assert.deepEqual(from([1, 2, 1, 3]).distinct().toArray(), [1, 2, 3]);
});

codeSampleTest("When_CodeSampleUnionWithMultipleSources_Expect_Concatenation", () => {
  assert.deepEqual(from([1]).union([2], [3]).toArray(), [1, 2, 3]);
});

codeSampleTest("When_CodeSampleOmitMultipleFields_Expect_RemovedColumns", () => {
  assert.deepEqual(
    from([{ a: 1, b: 2, c: 3 }])
      .omit("a", "c")
      .toArray(),
    [{ b: 2 }],
  );
});

codeSampleTest("When_CodeSampleDeriveObjectSpec_Expect_AddedColumns", () => {
  const result = from([{ a: 1, b: 2 }])
    .derive({
      total: (row) => row.a + row.b,
      label: (row) => "x" + row.a,
    })
    .toArray();

  assert.deepEqual(result, [{ a: 1, b: 2, total: 3, label: "x1" }]);
});

codeSampleTest("When_CodeSampleTakeSkipAndDrop_Expect_Windows", () => {
  const values = from([1, 2, 3, 4, 5]);

  assert.deepEqual(values.take(2).toArray(), [1, 2]);
  assert.deepEqual(values.skip(3).toArray(), [4, 5]);
  assert.deepEqual(values.drop(3).toArray(), [4, 5]);
});

codeSampleTest("When_CodeSampleForEachTerminal_Expect_VisitedInOrder", () => {
  const seen = [];
  const result = Sibyl.forEach((row) => seen.push(row.n))(from([{ n: 1 }, { n: 2 }, { n: 3 }]));

  assert.equal(result, undefined);
  assert.deepEqual(seen, [1, 2, 3]);
});

codeSampleTest("When_CodeSampleJoinByLeft_Expect_UnmatchedLeftRowsKept", () => {
  const left = [{ id: 1 }, { id: 2 }];
  const right = [{ id: 2 }, { id: 3 }];

  assert.deepEqual(
    from(left).joinBy(right, (row) => row.id, (row) => row.id, "left").toArray(),
    [{ id: 1 }, { id: 2 }],
  );
});

codeSampleTest("When_CodeSampleJoinByRight_Expect_UnmatchedRightRowsKept", () => {
  const left = [{ id: 1 }, { id: 2 }];
  const right = [{ id: 2 }, { id: 3 }];

  assert.deepEqual(
    from(left).joinBy(right, (row) => row.id, (row) => row.id, "right").toArray(),
    [{ id: 2 }, { id: 3 }],
  );
});

codeSampleTest("When_CodeSampleJoinByFull_Expect_UnmatchedRowsFromBothSides", () => {
  const left = [{ id: 1 }, { id: 2 }];
  const right = [{ id: 2 }, { id: 3 }];

  assert.deepEqual(
    from(left).joinBy(right, (row) => row.id, (row) => row.id, "full").toArray(),
    [{ id: 1 }, { id: 2 }, { id: 3 }],
  );
});

codeSampleTest("When_CodeSampleJoinBySemi_Expect_MatchedLeftRowsOnce", () => {
  const left = [{ id: 1 }, { id: 2 }, { id: 2 }];
  const right = [{ id: 2 }, { id: 2 }];

  assert.deepEqual(
    from(left).joinBy(right, (row) => row.id, (row) => row.id, "semi").toArray(),
    [{ id: 2 }, { id: 2 }],
  );
});

codeSampleTest("When_CodeSampleJoinByAnti_Expect_UnmatchedLeftRows", () => {
  const left = [{ id: 1 }, { id: 2 }];
  const right = [{ id: 2 }, { id: 3 }];

  assert.deepEqual(
    from(left).joinBy(right, (row) => row.id, (row) => row.id, "anti").toArray(),
    [{ id: 1 }],
  );
});

codeSampleTest("When_CodeSampleJoinRight_Expect_UnmatchedRightRowsKept", () => {
  const left = [{ id: 1 }, { id: 2 }];
  const right = [{ id: 2 }, { id: 3 }];

  assert.deepEqual(
    from(left).join(right, (a, b) => a.id === b.id, "right").toArray(),
    [{ id: 2 }, { id: 3 }],
  );
});

codeSampleTest("When_CodeSampleJoinCrossKind_Expect_CartesianProduct", () => {
  const left = [{ a: 1 }, { a: 2 }];
  const right = [{ b: "x" }];

  assert.deepEqual(from(left).join(right, null, "cross").toArray(), [
    { a: 1, b: "x" },
    { a: 2, b: "x" },
  ]);
});

codeSampleTest("When_CodeSamplePivotCountDistinct_Expect_UniqueCounts", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "countDistinct",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 2 },
    { region: "south", Q1: 1 },
  ]);
});

codeSampleTest("When_CodeSamplePivotStddev_Expect_PopulationDeviation", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "stddev",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 5 },
    { region: "south", Q1: 0 },
  ]);
});

codeSampleTest("When_CodeSamplePivotFirst_Expect_FirstCellValue", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "first",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 10 },
    { region: "south", Q1: 5 },
  ]);
});

codeSampleTest("When_CodeSamplePivotLast_Expect_LastCellValue", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "last",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 20 },
    { region: "south", Q1: 5 },
  ]);
});

codeSampleTest("When_CodeSamplePivotCollect_Expect_CellArrays", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "collect",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: [10, 20] },
    { region: "south", Q1: [5] },
  ]);
});

codeSampleTest("When_CodeSamplePivotStringAgg_Expect_JoinedCellValues", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "stringAgg",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: "10,20" },
    { region: "south", Q1: "5" },
  ]);
});

codeSampleTest("When_CodeSamplePivotCount_Expect_CellRowCounts", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "count",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 2 },
    { region: "south", Q1: 1 },
  ]);
});

codeSampleTest("When_CodeSamplePivotAvg_Expect_CellAverages", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "avg",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 15 },
    { region: "south", Q1: 5 },
  ]);
});

codeSampleTest("When_CodeSamplePivotMin_Expect_CellMinimums", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "min",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 10 },
    { region: "south", Q1: 5 },
  ]);
});

codeSampleTest("When_CodeSamplePivotMax_Expect_CellMaximums", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "max",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 20 },
    { region: "south", Q1: 5 },
  ]);
});

codeSampleTest("When_CodeSamplePivotMedian_Expect_CellMedian", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      "median",
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 15 },
    { region: "south", Q1: 5 },
  ]);
});

codeSampleTest("When_CodeSamplePivotFunction_Expect_CustomCellValue", () => {
  const sales = [
    { region: "north", quarter: "Q1", amount: 10 },
    { region: "north", quarter: "Q1", amount: 20 },
    { region: "south", quarter: "Q1", amount: 5 },
  ];

  const result = from(sales)
    .pivot(
      (sale) => ({ region: sale.region }),
      (sale) => sale.quarter,
      (sale) => sale.amount,
      (rows) => rows.length,
    )
    .toArray();

  assert.deepEqual(result, [
    { region: "north", Q1: 2 },
    { region: "south", Q1: 1 },
  ]);
});

codeSampleTest("When_CodeSampleInvalidPivotAggregation_Expect_TypeError", () => {
  expectTypeError(() =>
    from([{ region: "north", amount: 1 }]).pivot(
      (row) => ({ region: row.region }),
      (row) => row.region,
      (row) => row.amount,
      "unknown",
    ),
  );
});

codeSampleTest("When_CodeSampleInvalidJoinKind_Expect_TypeError", () => {
  expectTypeError(() => from([{ id: 1 }]).join([{ id: 1 }], (a, b) => a.id === b.id, "unknown"));
});

codeSampleTest("When_CodeSampleInvalidChunkSize_Expect_TypeError", () => {
  expectTypeError(() => from([1]).chunk(0));
});

codeSampleTest("When_CodeSampleInvalidPercentile_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.percentile([1, 2], 101));
});

codeSampleTest("When_CodeSampleInvalidSource_Expect_TypeError", () => {
  expectTypeError(() => from(null));
});

codeSampleTest("When_CodeSampleDropNullsAndFillNull_Expect_CleanRows", () => {
  const rows = [
    { name: "Ada", score: null },
    { name: null, score: 10 },
    { name: "Linus", score: 5 },
  ];

  const result = from(rows)
    .dropNulls((row) => row.name)
    .fillNull({ score: 0 })
    .toArray();

  assert.deepEqual(result, [
    { name: "Ada", score: 0 },
    { name: "Linus", score: 5 },
  ]);
});

codeSampleTest("When_CodeSampleCoalesce_Expect_FirstDefinedValue", () => {
  assert.equal(coalesce(null, undefined, 0), 0);
  assert.equal(coalesce(null, false), false);
});

codeSampleTest("When_CodeSampleIntersectWithoutSelector_Expect_CommonValues", () => {
  assert.deepEqual(from([1, 2, 3]).intersect([2, 3, 4]).toArray(), [2, 3]);
});

codeSampleTest("When_CodeSampleExceptWithoutSelector_Expect_Difference", () => {
  assert.deepEqual(from([1, 2, 3]).except([2, 3, 4]).toArray(), [1]);
});

// ======================================================================
// Functions from the "You don't need Lodash/Underscore" list
// ======================================================================

test("When_NewFunctionsRequested_Expect_TheyAreExported", () => {
  const names = [
    // steps
    "compact",
    "reject",
    "difference",
    "dropRight",
    "takeRight",
    "initial",
    "tail",
    "reverse",
    "slice",
    "fill",
    "flatten",
    "flattenDeep",
    "without",
    "pull",
    "unionBy",
    "uniq",
    "unique",
    "uniqWith",
    "pick",
    "pickBy",
    "groupBy",
    "orderBy",
    "pluck",
    // terminals
    "find",
    "findIndex",
    "indexOf",
    "lastIndexOf",
    "includes",
    "every",
    "some",
    "size",
    "sample",
    "minBy",
    "maxBy",
    "keyBy",
    "toObject",
    "reduceRight",
    "each",
    "head",
    // value utilities
    "isArray",
    "isArrayBuffer",
    "isDate",
    "isFunction",
    "isString",
    "isPlainObject",
    "isFinite",
    "isInteger",
    "isNaN",
    "isNil",
    "isNull",
    "isUndefined",
    "castArray",
    "cloneDeep",
    "isEmpty",
    "gt",
    "gte",
    "keys",
    "values",
    "toPairs",
    "fromPairs",
    "invert",
    "mapKeys",
    "assign",
    "extend",
    "defaults",
    "has",
    "capitalize",
    "lowerFirst",
    "upperFirst",
    "toLower",
    "toUpper",
    "trim",
    "padStart",
    "padEnd",
    "repeat",
    "replace",
    "split",
    "startsWith",
    "endsWith",
    "clamp",
    "inRange",
    "random",
    "range",
    "times",
    "after",
    "partial",
    "bind",
    "debounce",
    "throttle",
  ];

  for (const name of names) {
    assert.equal(typeof Sibyl[name], "function", `${name} should be exported`);
  }
});

test("When_CompatibilityAliases_Expect_SameFunctions", () => {
  assert.equal(Sibyl.head, Sibyl.first);
  assert.equal(Sibyl.each, Sibyl.forEach);
  assert.equal(Sibyl.extend, Sibyl.assign);
  assert.equal(Sibyl.uniq, Sibyl.distinct);
  assert.equal(Sibyl.unique, Sibyl.distinct);
  assert.equal(Sibyl.difference, Sibyl.except);
  assert.equal(Sibyl.initial, Sibyl.dropRight);
  assert.equal(Sibyl.pull, Sibyl.without);
  assert.equal(Sibyl.pluck, Sibyl.map);
  assert.deepEqual(from([{ name: "Ada" }]).pluck((row) => row.name).toArray(), ["Ada"]);
});

// ----- array and sequence steps -----

test("When_Compact_Expect_FalsyRowsRemoved", () => {
  assert.deepEqual(from([0, 1, false, 2, "", 3, null, undefined]).compact().toArray(), [
    1,
    2,
    3,
  ]);
});

test("When_Reject_Expect_ComplementOfFilter", () => {
  assert.deepEqual(
    from([1, 2, 3, 4, 5]).reject((value) => value % 2 === 0).toArray(),
    [1, 3, 5],
  );
});

test("When_Difference_Expect_RowsMissingFromOther", () => {
  assert.deepEqual(from([1, 2, 3, 4, 5]).difference([2, 5]).toArray(), [1, 3, 4]);
});

test("When_DifferenceWithSelector_Expect_ObjectKeysCompared", () => {
  const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];

  assert.deepEqual(
    from(rows)
      .difference([{ id: 2 }], (row) => row.id)
      .toArray(),
    [{ id: 1 }, { id: 3 }],
  );
});

test("When_DropRight_Expect_LastRowsDropped", () => {
  assert.deepEqual(from([1, 2, 3]).dropRight().toArray(), [1, 2]);
  assert.deepEqual(from([1, 2, 3, 4]).dropRight(2).toArray(), [1, 2]);
  assert.deepEqual(from([1, 2]).dropRight(5).toArray(), []);
});

test("When_Initial_Expect_LastRowsDropped", () => {
  assert.deepEqual(from([5, 4, 3, 2, 1]).initial(2).toArray(), [5, 4, 3]);
});

test("When_TakeRight_Expect_LastRowsKept", () => {
  assert.deepEqual(from([1, 2, 3]).takeRight().toArray(), [3]);
  assert.deepEqual(from([1, 2, 3]).takeRight(2).toArray(), [2, 3]);
  assert.deepEqual(from([1, 2, 3]).takeRight(5).toArray(), [1, 2, 3]);
  assert.deepEqual(from([1, 2, 3]).takeRight(0).toArray(), []);
});

test("When_Tail_Expect_AllButFirstRow", () => {
  assert.deepEqual(from([1, 2, 3]).tail().toArray(), [2, 3]);
  assert.deepEqual(from([1]).tail().toArray(), []);
});

test("When_Reverse_Expect_ReversedRowsWithoutMutatingSource", () => {
  const rows = [1, 2, 3];

  assert.deepEqual(from(rows).reverse().toArray(), [3, 2, 1]);
  assert.deepEqual(rows, [1, 2, 3]);
});

test("When_Slice_Expect_PortionWithArrayIndexSemantics", () => {
  assert.deepEqual(from([1, 2, 3, 4]).slice(1, 3).toArray(), [2, 3]);
  assert.deepEqual(from([1, 2, 3, 4]).slice(-2).toArray(), [3, 4]);
  assert.deepEqual(from([1, 2, 3, 4]).slice(1).toArray(), [2, 3, 4]);
});

test("When_FlattenOneLevel_Expect_NestedIterablesExpanded", () => {
  assert.deepEqual(from([[1, [2]], [3]]).flatten().toArray(), [1, [2], 3]);
});

test("When_FlattenDepthTwo_Expect_TwoLevelsExpanded", () => {
  assert.deepEqual(from([[1, [2]]]).flatten(2).toArray(), [1, 2]);
});

test("When_FlattenDeep_Expect_AllLevelsExpanded", () => {
  assert.deepEqual(from([1, [[2], [3, [4]], 5]]).flattenDeep().toArray(), [1, 2, 3, 4, 5]);
});

test("When_FlattenZero_Expect_RowsUntouched", () => {
  assert.deepEqual(from([[1], [2]]).flatten(0).toArray(), [[1], [2]]);
});

test("When_FlattenStrings_Expect_StringsNotSplit", () => {
  assert.deepEqual(from(["ab", ["cd"]]).flatten().toArray(), ["ab", "cd"]);
});

test("When_FlattenInvalidDepth_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.flatten(-1));
  expectTypeError(() => Sibyl.flatten(1.5));
});

test("When_Without_Expect_MatchingValuesRemoved", () => {
  assert.deepEqual(from([1, 2, 3, 2]).without(2).toArray(), [1, 3]);
  assert.deepEqual(from([NaN, 1]).without(NaN).toArray(), [1]);
});

test("When_WithoutObjects_Expect_StructuralComparison", () => {
  assert.deepEqual(from([{ a: 1 }, { a: 2 }]).without({ a: 1 }).toArray(), [{ a: 2 }]);
});

test("When_Pull_Expect_ImmutableWithout", () => {
  const rows = [1, 2, 3];

  assert.deepEqual(from(rows).pull(2).toArray(), [1, 3]);
  assert.deepEqual(rows, [1, 2, 3]);
});

test("When_UnionBy_Expect_FirstRowPerKey", () => {
  assert.deepEqual(
    from([2.1])
      .unionBy(Math.floor, [1.2, 2.3])
      .toArray(),
    [2.1, 1.2],
  );
});

test("When_Uniq_Expect_FirstRowPerValue", () => {
  assert.deepEqual(from([1, 2, 1, 3, 2]).uniq().toArray(), [1, 2, 3]);
});

test("When_UniqWith_Expect_CustomEquality", () => {
  assert.deepEqual(
    from([{ x: 1, y: 2 }, { x: 2, y: 1 }, { x: 1, y: 2 }])
      .uniqWith((left, right) => left.x === right.x)
      .toArray(),
    [{ x: 1, y: 2 }, { x: 2, y: 1 }],
  );
});

test("When_Fill_Expect_RangeReplacedWithoutMutation", () => {
  const rows = [4, 6, 8, 10];

  assert.deepEqual(from(rows).fill("*", 1, 3).toArray(), [4, "*", "*", 10]);
  assert.deepEqual(rows, [4, 6, 8, 10]);
});

test("When_GroupBy_Expect_KeyAndValuesRows", () => {
  assert.deepEqual(from([1.3, 2.1, 2.4]).groupBy(Math.floor).toArray(), [
    { key: 1, values: [1.3] },
    { key: 2, values: [2.1, 2.4] },
  ]);
});

test("When_GroupByObjects_Expect_StructuralKeys", () => {
  const rows = [
    { user: "ada", role: "admin" },
    { user: "linus", role: "admin" },
  ];

  assert.deepEqual(from(rows).groupBy((row) => ({ role: row.role })).toArray(), [
    {
      key: { role: "admin" },
      values: [
        { user: "ada", role: "admin" },
        { user: "linus", role: "admin" },
      ],
    },
  ]);
});

test("When_GroupByWithoutSelector_Expect_IdentityKeys", () => {
  assert.deepEqual(from(["a", "b", "a"]).groupBy().toArray(), [
    { key: "a", values: ["a", "a"] },
    { key: "b", values: ["b"] },
  ]);
});

test("When_OrderByMultipleCriteria_Expect_StableMultiKeySort", () => {
  const rows = [
    { team: "b", age: 2 },
    { team: "a", age: 3 },
    { team: "a", age: 1 },
  ];

  assert.deepEqual(
    from(rows)
      .orderBy(
        (row) => row.team,
        [(row) => row.age, "desc"],
      )
      .toArray(),
    [
      { team: "a", age: 3 },
      { team: "a", age: 1 },
      { team: "b", age: 2 },
    ],
  );
});

test("When_OrderByDirectionOnly_Expect_Descending", () => {
  assert.deepEqual(
    from([1, 3, 2]).orderBy([(value) => value, "desc"]).toArray(),
    [3, 2, 1],
  );
});

test("When_OrderByInvalidCriterion_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.orderBy([(value) => value, "sideways"]));
  expectTypeError(() => Sibyl.orderBy(42));
});

test("When_DropRightInvalidCount_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.dropRight(-1));
  expectTypeError(() => Sibyl.dropRight(1.5));
});

test("When_TakeRightInvalidCount_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.takeRight(-1));
  expectTypeError(() => Sibyl.takeRight(1.5));
});

// ----- pick / pickBy / omit -----

test("When_PickStep_Expect_OnlySelectedColumns", () => {
  assert.deepEqual(from([{ a: 1, b: 2, c: 3 }]).pick("a", "c").toArray(), [{ a: 1, c: 3 }]);
});

test("When_PickObject_Expect_OnlyExistingKeys", () => {
  assert.deepEqual(Sibyl.pick({ a: 1, b: "2", c: 3 }, ["a", "c", "x"]), { a: 1, c: 3 });
});

test("When_PickByStep_Expect_TruthyValuesKept", () => {
  assert.deepEqual(
    from([{ a: 1, b: null, c: 3, d: false }]).pickBy((value) => Boolean(value)).toArray(),
    [{ a: 1, c: 3 }],
  );
});

test("When_PickByObject_Expect_TruthyValuesKept", () => {
  assert.deepEqual(Sibyl.pickBy({ a: 1, b: null, c: 3, d: false, e: undefined }), {
    a: 1,
    c: 3,
  });
});

test("When_PickWithFunction_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.pick((value) => Boolean(value)));
});

test("When_OmitObject_Expect_NewObjectWithoutColumns", () => {
  const object = { a: 1, b: "2", c: 3 };

  assert.deepEqual(Sibyl.omit(object, ["a", "c"]), { b: "2" });
  assert.deepEqual(object, { a: 1, b: "2", c: 3 });
});

// ----- terminals and lookups -----

test("When_Find_Expect_FirstMatchingRow", () => {
  const rows = [
    { user: "barney", age: 36 },
    { user: "fred", age: 40 },
  ];

  assert.equal(Sibyl.find(rows, (row) => row.age < 40), rows[0]);
  assert.equal(from(rows).find((row) => row.age > 100), undefined);
});

test("When_FindIndex_Expect_IndexOrMinusOne", () => {
  assert.equal(Sibyl.findIndex([10, 20, 30], (value) => value >= 20), 1);
  assert.equal(Sibyl.findIndex([10], (value) => value > 100), -1);
});

test("When_IndexOf_Expect_FirstMatchingIndex", () => {
  assert.equal(Sibyl.indexOf([2, 9, 9], 9), 1);
  assert.equal(Sibyl.indexOf([{ id: 1 }, { id: 2 }], 2, (row) => row.id), 1);
  assert.equal(Sibyl.indexOf([1, NaN], NaN), 1);
  assert.equal(Sibyl.indexOf([1], 2), -1);
});

test("When_IndexOfString_Expect_SubstringIndex", () => {
  assert.equal(Sibyl.indexOf("abcd", "bc"), 1);
  assert.equal(Sibyl.lastIndexOf("abcb", "b"), 3);
  assert.equal(Sibyl.includes("abcd", "bc"), true);
  assert.equal(Sibyl.includes("abcd", "xy"), false);
});

test("When_LastIndexOf_Expect_LastMatchingIndex", () => {
  assert.equal(Sibyl.lastIndexOf([2, 9, 9], 9), 2);
  assert.equal(from([1, 2, 3]).lastIndexOf(4), -1);
});

test("When_Includes_Expect_Boolean", () => {
  assert.equal(Sibyl.includes([1, 2, 3], 2), true);
  assert.equal(Sibyl.includes([1, 2, 3], 4), false);
  assert.equal(Sibyl.includes([{ id: 1 }], 1, (row) => row.id), true);
});

test("When_EveryAndSome_Expect_Quantifiers", () => {
  assert.equal(Sibyl.every([10, 20, 30], (value) => value >= 10), true);
  assert.equal(Sibyl.every([10, 9], (value) => value >= 10), false);
  assert.equal(Sibyl.every([], () => false), true);
  assert.equal(Sibyl.some([10, 9], (value) => value >= 10), true);
  assert.equal(Sibyl.some([9], (value) => value >= 10), false);
  assert.equal(Sibyl.some([], () => true), false);
});

test("When_Size_Expect_RowsCharactersOrKeys", () => {
  assert.equal(Sibyl.size([1, 2, 3]), 3);
  assert.equal(Sibyl.size("abc"), 3);
  assert.equal(Sibyl.size({ a: 1, b: 2 }), 2);
  assert.equal(Sibyl.size(new Set([1, 2])), 2);
  assert.equal(Sibyl.size(null), 0);
  assert.equal(from([1, 2]).size(), 2);
});

test("When_Sample_Expect_OneOfTheRows", () => {
  assert.equal(Sibyl.sample([42]), 42);
  assert.equal(Sibyl.sample([]), undefined);
  assert.equal([1, 2, 3].includes(Sibyl.sample([1, 2, 3])), true);
});

test("When_MinByAndMaxBy_Expect_RowWithExtremeValue", () => {
  const rows = [{ value: 6 }, { value: 2 }, { value: 4 }];

  assert.equal(Sibyl.minBy(rows, (row) => row.value), rows[1]);
  assert.equal(Sibyl.maxBy(rows, (row) => row.value), rows[0]);
  assert.equal(Sibyl.minBy([], (row) => row.value), undefined);
  assert.equal(from(rows).maxBy((row) => row.value), rows[0]);
});

test("When_MinByNullishValues_Expect_TheyAreSkipped", () => {
  const rows = [{ value: null }, { value: 3 }, { value: 1 }];

  assert.equal(Sibyl.minBy(rows, (row) => row.value), rows[2]);
});

test("When_KeyBy_Expect_ObjectKeyedBySelector", () => {
  const rows = [
    { id: "a1", title: "abc" },
    { id: "b2", title: "def" },
  ];

  assert.deepEqual(Sibyl.keyBy(rows, (row) => row.id), {
    a1: { id: "a1", title: "abc" },
    b2: { id: "b2", title: "def" },
  });
});

test("When_ToObject_Expect_KeyAndValueSelectors", () => {
  const rows = [
    { id: "a", amount: 10 },
    { id: "b", amount: 20 },
  ];

  assert.deepEqual(
    Sibyl.toObject(
      rows,
      (row) => row.id,
      (row) => row.amount,
    ),
    { a: 10, b: 20 },
  );
});

test("When_ReduceRight_Expect_RightToLeftAccumulation", () => {
  assert.equal(Sibyl.reduceRight((text, value) => text + value, "")([1, 2, 3]), "321");
  assert.equal(from([1, 2, 3]).reduceRight((text, value) => text + value, ""), "321");
});

test("When_EachAlias_Expect_VisitorCalledPerRow", () => {
  const seen = [];

  Sibyl.each((value) => seen.push(value))([1, 2, 3]);
  from([4]).each((value) => seen.push(value));
  assert.deepEqual(seen, [1, 2, 3, 4]);
});

test("When_HeadAlias_Expect_FirstRow", () => {
  assert.equal(Sibyl.head([1, 2, 3]), 1);
  assert.equal(from([1, 2, 3]).head(), 1);
});

// ----- object utilities -----

test("When_KeysAndValues_Expect_NativeObjectViews", () => {
  assert.deepEqual(Sibyl.keys({ one: 1, two: 2 }), ["one", "two"]);
  assert.deepEqual(Sibyl.values({ one: 1, two: 2 }), [1, 2]);
  assert.deepEqual(Sibyl.keys(null), []);
  assert.deepEqual(Sibyl.values(null), []);
});

test("When_ToPairsAndFromPairs_Expect_RoundTrip", () => {
  assert.deepEqual(Sibyl.toPairs({ one: 1, two: 2 }), [
    ["one", 1],
    ["two", 2],
  ]);
  assert.deepEqual(Sibyl.fromPairs([["a", 1], ["b", 2]]), { a: 1, b: 2 });
});

test("When_Invert_Expect_LastKeyWins", () => {
  assert.deepEqual(Sibyl.invert({ a: 1, b: 2, c: 1 }), { 1: "c", 2: "b" });
});

test("When_MapKeys_Expect_ValuesAndKeysPassedToIteratee", () => {
  assert.deepEqual(
    Sibyl.mapKeys({ a: 1, b: 2 }, (value, key) => key + value),
    { a1: 1, b2: 2 },
  );
});

test("When_AssignAndExtend_Expect_NewMergedObject", () => {
  const target = { a: 1 };

  assert.deepEqual(Sibyl.assign(target, { b: 2 }), { a: 1, b: 2 });
  assert.deepEqual(Sibyl.extend(target, { b: 2 }), { a: 1, b: 2 });
  assert.deepEqual(target, { a: 1 });
});

test("When_Defaults_Expect_FirstDefinedValueWins", () => {
  assert.deepEqual(Sibyl.defaults({ a: 3 }, { a: 1, b: 2 }), { a: 3, b: 2 });
  assert.deepEqual(Sibyl.defaults({ a: undefined }, { a: 1, b: 2 }), { a: 1, b: 2 });
});

test("When_Has_Expect_OwnPropertiesOnly", () => {
  const prototype = { inherited: true };
  const object = Object.create(prototype);
  object.own = 1;

  assert.equal(Sibyl.has(object, "own"), true);
  assert.equal(Sibyl.has(object, "inherited"), false);
  assert.equal(Sibyl.has(null, "own"), false);
});

// ----- type predicates and value utilities -----

test("When_TypePredicates_Expect_NativeResults", () => {
  assert.equal(Sibyl.isArray([]), true);
  assert.equal(Sibyl.isArray({}), false);
  assert.equal(Sibyl.isArrayBuffer(new ArrayBuffer(2)), true);
  assert.equal(Sibyl.isArrayBuffer([]), false);
  assert.equal(Sibyl.isDate(new Date()), true);
  assert.equal(Sibyl.isFunction(() => {}), true);
  assert.equal(Sibyl.isString("a"), true);
  assert.equal(Sibyl.isString(1), false);
  assert.equal(Sibyl.isPlainObject({}), true);
  assert.equal(Sibyl.isPlainObject(Object.create(null)), true);
  assert.equal(Sibyl.isPlainObject(new Date()), false);
  assert.equal(Sibyl.isFinite(3), true);
  assert.equal(Sibyl.isFinite("3"), false);
  assert.equal(Sibyl.isInteger(3), true);
  assert.equal(Sibyl.isInteger(3.5), false);
  assert.equal(Sibyl.isNaN(NaN), true);
  assert.equal(Sibyl.isNaN("NaN"), false);
  assert.equal(Sibyl.isNil(null), true);
  assert.equal(Sibyl.isNil(undefined), true);
  assert.equal(Sibyl.isNil(0), false);
  assert.equal(Sibyl.isNull(null), true);
  assert.equal(Sibyl.isUndefined(undefined), true);
});

test("When_CastArray_Expect_ArrayWrapper", () => {
  const array = [1, 2];

  assert.equal(Sibyl.castArray(array), array);
  assert.deepEqual(Sibyl.castArray(1), [1]);
  assert.deepEqual(Sibyl.castArray(), []);
  assert.equal(Sibyl.castArray(undefined).length, 1);
  assert.equal(Sibyl.castArray(undefined)[0], undefined);
});

test("When_CloneDeep_Expect_IndependentNestedCopy", () => {
  const original = { user: { name: "Ada", tags: ["math"] }, created: new Date(0) };
  const copy = Sibyl.cloneDeep(original);

  copy.user.name = "Grace";
  copy.user.tags.push("navy");

  assert.equal(original.user.name, "Ada");
  assert.deepEqual(original.user.tags, ["math"]);
  assert.equal(copy.created instanceof Date, true);
  assert.equal(copy.created.getTime(), 0);
});

test("When_CloneDeepCircular_Expect_CyclePreserved", () => {
  const original = { name: "node" };
  original.self = original;

  const copy = Sibyl.cloneDeep(original);

  assert.equal(copy !== original, true);
  assert.equal(copy.self, copy);
});

test("When_IsEmpty_Expect_EmptyValuesOnly", () => {
  assert.equal(Sibyl.isEmpty(null), true);
  assert.equal(Sibyl.isEmpty(undefined), true);
  assert.equal(Sibyl.isEmpty(""), true);
  assert.equal(Sibyl.isEmpty([]), true);
  assert.equal(Sibyl.isEmpty({}), true);
  assert.equal(Sibyl.isEmpty(new Map()), true);
  assert.equal(Sibyl.isEmpty("a"), false);
  assert.equal(Sibyl.isEmpty([0]), false);
  assert.equal(Sibyl.isEmpty({ a: 1 }), false);
});

test("When_GtAndGte_Expect_Comparisons", () => {
  assert.equal(Sibyl.gt(3, 2), true);
  assert.equal(Sibyl.gt(2, 2), false);
  assert.equal(Sibyl.gte(2, 2), true);
  assert.equal(Sibyl.gte(2, 3), false);
});

// ----- string utilities -----

test("When_StringCaseHelpers_Expect_LodashBehaviour", () => {
  assert.equal(Sibyl.capitalize("FRED"), "Fred");
  assert.equal(Sibyl.lowerFirst("FRED"), "fRED");
  assert.equal(Sibyl.upperFirst("fred"), "Fred");
  assert.equal(Sibyl.toLower("FOOBAR"), "foobar");
  assert.equal(Sibyl.toUpper("foobar"), "FOOBAR");
});

test("When_Trim_Expect_WhitespaceOrCustomChars", () => {
  assert.equal(Sibyl.trim("  abc  "), "abc");
  assert.equal(Sibyl.trim("--abc--", "-"), "abc");
});

test("When_PadStartAndPadEnd_Expect_Padding", () => {
  assert.equal(Sibyl.padStart("123", 5, "0"), "00123");
  assert.equal(Sibyl.padEnd("123", 5, "0"), "12300");
});

test("When_RepeatAndReplace_Expect_NativeStringOperations", () => {
  assert.equal(Sibyl.repeat("abc", 2), "abcabc");
  assert.equal(Sibyl.replace("a-b-c", /-/g, "+"), "a+b+c");
});

test("When_Split_Expect_PartsAndLimit", () => {
  assert.deepEqual(Sibyl.split("a,b", ","), ["a", "b"]);
  assert.deepEqual(Sibyl.split("a,b,c", ",", 2), ["a", "b"]);
});

test("When_StartsWithAndEndsWith_Expect_Boolean", () => {
  assert.equal(Sibyl.startsWith("sibyl", "sib"), true);
  assert.equal(Sibyl.startsWith("sibyl", "sib", 1), false);
  assert.equal(Sibyl.endsWith("sibyl", "byl"), true);
  assert.equal(Sibyl.endsWith("sibyl", "sib"), false);
});

// ----- number utilities -----

test("When_Clamp_Expect_ValueInsideBounds", () => {
  assert.equal(Sibyl.clamp(10, 5), 5);
  assert.equal(Sibyl.clamp(-10, -5, 5), -5);
  assert.equal(Sibyl.clamp(3, 1, 5), 3);
});

test("When_InRange_Expect_HalfOpenInterval", () => {
  assert.equal(Sibyl.inRange(3, 2, 4), true);
  assert.equal(Sibyl.inRange(4, 2, 4), false);
  assert.equal(Sibyl.inRange(2, 4), true);
  assert.equal(Sibyl.inRange(4, 4, 2), false);
});

test("When_Random_Expect_ValueInsideBounds", () => {
  for (let index = 0; index < 25; index += 1) {
    const value = Sibyl.random(3, 7);
    assert.equal(Number.isInteger(value), true);
    assert.equal(value >= 3 && value <= 7, true);
  }

  const floating = Sibyl.random(1.5, 2.5);
  assert.equal(floating >= 1.5 && floating < 2.5, true);
  assert.equal(Sibyl.random(2, 2), 2);
});

test("When_Range_Expect_Progression", () => {
  assert.deepEqual(Sibyl.range(4), [0, 1, 2, 3]);
  assert.deepEqual(Sibyl.range(-4), [0, -1, -2, -3]);
  assert.deepEqual(Sibyl.range(1, 5), [1, 2, 3, 4]);
  assert.deepEqual(Sibyl.range(0, 20, 5), [0, 5, 10, 15]);
  assert.deepEqual(Sibyl.range(5, 0, -2), [5, 3, 1]);
  expectTypeError(() => Sibyl.range(0, 1, 0));
});

test("When_Times_Expect_IterateePerIndex", () => {
  assert.deepEqual(Sibyl.times(3, (index) => index * 2), [0, 2, 4]);
  assert.equal(Sibyl.times(2).length, 2);
  assert.equal(Sibyl.times(2).every((value) => value === undefined), true);
  expectTypeError(() => Sibyl.times(-1));
});

// ----- function utilities -----

test("When_After_Expect_CallsFromNthInvocation", () => {
  const calls = [];
  const fn = Sibyl.after(3, (value) => {
    calls.push(value);
    return value * 2;
  });

  assert.equal(fn(1), undefined);
  assert.equal(fn(2), undefined);
  assert.equal(fn(3), 6);
  assert.equal(fn(4), 8);
  assert.deepEqual(calls, [3, 4]);
});

test("When_Partial_Expect_BoundLeadingArguments", () => {
  const greet = (greeting, name, punctuation) => greeting + name + punctuation;
  const hello = Sibyl.partial(greet, "Hello, ");

  assert.equal(hello("Ada", "!"), "Hello, Ada!");
});

test("When_Bind_Expect_ThisAndLeadingArguments", () => {
  const object = {
    base: 10,
    add(left, right) {
      return this.base + left + right;
    },
  };
  const bound = Sibyl.bind(object.add, object, 5);

  assert.equal(bound(2), 17);
});

test("When_DebounceCalledRepeatedly_Expect_OneTrailingCall", async () => {
  let calls = 0;
  const debounced = Sibyl.debounce(() => {
    calls += 1;
  }, 20);

  debounced();
  debounced();
  debounced();
  assert.equal(calls, 0);

  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(calls, 1);
});

test("When_DebounceFlush_Expect_ImmediateCall", () => {
  let calls = 0;
  const debounced = Sibyl.debounce(() => {
    calls += 1;
    return calls;
  }, 50);

  debounced();
  assert.equal(debounced.flush(), 1);
  assert.equal(calls, 1);
  debounced.cancel();
});

test("When_ThrottleCalledRepeatedly_Expect_LeadingAndTrailingCalls", async () => {
  let calls = 0;
  const throttled = Sibyl.throttle(() => {
    calls += 1;
  }, 20);

  throttled();
  assert.equal(calls, 1);
  throttled();
  assert.equal(calls, 1);

  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(calls, 2);
});

test("When_DebounceAndThrottleInvalidWait_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.debounce(() => {}, -1));
  expectTypeError(() => Sibyl.throttle(() => {}, -1));
});

test("When_AfterInvalidCount_Expect_TypeError", () => {
  expectTypeError(() => Sibyl.after(-1, () => {}));
});

// ----- integration -----

test("When_NewStepsChained_Expect_ComposableFlow", () => {
  const rows = [
    { team: "b", score: null },
    { team: "a", score: 3 },
    { team: "a", score: 1 },
    { team: "b", score: 2 },
    { team: "a", score: 3 },
  ];

  const result = from(rows)
    .dropNulls((row) => row.score)
    .uniq((row) => row.team + ":" + row.score)
    .orderBy((row) => row.team, [(row) => row.score, "desc"])
    .pick("team", "score")
    .toArray();

  assert.deepEqual(result, [
    { team: "a", score: 3 },
    { team: "a", score: 1 },
    { team: "b", score: 2 },
  ]);
});

test("When_GroupByFlow_Expect_ValuesCanBeAggregated", () => {
  const rows = [
    { type: "a", amount: 10 },
    { type: "b", amount: 5 },
    { type: "a", amount: 20 },
  ];

  const result = from(rows)
    .groupBy((row) => row.type)
    .derive((group) => ({ total: sum(group.values, (row) => row.amount) }))
    .toArray();

  assert.deepEqual(result, [
    { key: "a", values: [rows[0], rows[2]], total: 30 },
    { key: "b", values: [rows[1]], total: 5 },
  ]);
});

// ======================================================================
// Runner
// ======================================================================

const runSibylTests = async () => {
  const results = [];

  for (const { name, fn, category } of tests) {
    try {
      await fn();
      results.push({ name, category, ok: true });
    } catch (error) {
      results.push({ name, category, ok: false, error });
    }
  }

  return results;
};

const api = { tests, run: runSibylTests };
global.SibylTests = api;
global.runSibylTests = runSibylTests;

if (typeof module === "object" && module && module.exports) {
  module.exports = api;
}
})(globalThis);
