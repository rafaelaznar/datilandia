/* datilandia · engine · 11-pivot (index.html 16969-19763) */
"use strict";

    /* =====================================================================
       5.6a PIVOT QUERY
       PIVOT is a small declarative dialect on top of the SELECT engine:
       the query is parsed here, translated into a few SELECT statements and
       the rows are post-processed into the final pivot table. The SELECT
       engine still does the scanning, filtering, grouping, ordering and
       HAVING work; this module only knows how to turn a PIVOT query into
       those SELECTs and how to assemble their results.
       ===================================================================== */

    /** Parser of the PIVOT dialect. It uses the SQL lexer, keeps the original
     *  text of every expression and produces a plain object (the AST). */
    class PivotParser {
      constructor(sql) {
        this.sql = String(sql);
        this.tokens = new SqlLexer(this.sql).tokenize();
        this.pos = 0;
      }

      peek(offset) {
        return this.tokens[this.pos + (offset || 0)] || this.tokens[this.tokens.length - 1];
      }

      next() {
        const token = this.peek();
        if (this.pos < this.tokens.length - 1) {
          this.pos += 1;
        }
        return token;
      }

      atEnd() {
        return this.peek().type === "eof";
      }

      isWord(token, word) {
        return Boolean(token)
          && (token.type === "identifier" || token.type === "keyword")
          && String(token.value).toUpperCase() === String(word).toUpperCase();
      }

      peekWord(word, offset) {
        return this.isWord(this.peek(offset), word);
      }

      isPunct(token, value) {
        return Boolean(token) && token.type === "punct" && token.value === value;
      }

      peekPunct(value, offset) {
        return this.isPunct(this.peek(offset), value);
      }

      describe(token) {
        return token && token.type !== "eof" ? (token.raw || token.value) : I18n.t("pivot.parse.end");
      }

      error(token, key, params) {
        const where = token || this.peek();
        throw new SqlParseError(I18n.t(key, params || {}), {
          line: where.line,
          col: where.col,
          snippet: sqlSnippet(this.sql, where.line, where.col),
          hint: I18n.t("pivot.parse.hint"),
        });
      }

      expectWord(word) {
        const token = this.next();
        if (!this.isWord(token, word)) {
          this.error(token, "pivot.parse.expected", { expected: word, found: this.describe(token) });
        }
        return token;
      }

      expectPunct(value) {
        const token = this.next();
        if (!this.isPunct(token, value)) {
          this.error(token, "pivot.parse.expected", { expected: value, found: this.describe(token) });
        }
        return token;
      }

      raw(start, end) {
        return end > start ? this.sql.slice(this.tokens[start].start, this.tokens[end - 1].end) : "";
      }

      /** Consumes tokens until one of the stop words/punctuation at depth 0.
       *  The stop token is left for the caller. */
      takeUntil(stopWords, stopPuncts) {
        const words = (stopWords || []).map((word) => String(word).toUpperCase());
        const puncts = stopPuncts || [];
        let depth = 0;
        while (!this.atEnd()) {
          const token = this.peek();
          if (token.type === "punct") {
            if (token.value === "(") {
              depth += 1;
            } else if (token.value === ")") {
              if (depth === 0) {
                return;
              }
              depth -= 1;
            } else if (depth === 0 && puncts.includes(token.value)) {
              return;
            }
          }
          if (depth === 0 && (token.type === "identifier" || token.type === "keyword")) {
            if (words.includes(String(token.value).toUpperCase())) {
              return;
            }
          }
          this.next();
        }
      }

      /** Finds where the expression of a dimension ends: the alias and the
       *  options are parsed separately. */
      dimensionBoundary() {
        let depth = 0;
        for (let index = this.pos; index < this.tokens.length; index += 1) {
          const token = this.tokens[index];
          if (token.type === "eof") {
            return { exprEnd: index, optionsStart: index, alias: null };
          }
          if (token.type === "punct") {
            if (token.value === "(") {
              depth += 1;
              continue;
            }
            if (token.value === ")") {
              if (depth === 0) {
                return { exprEnd: index, optionsStart: index, alias: null };
              }
              depth -= 1;
              continue;
            }
            if (depth === 0 && token.value === ",") {
              return { exprEnd: index, optionsStart: index, alias: null };
            }
          }
          if (depth !== 0) {
            continue;
          }
          if (this.isWord(token, "WHERE") || this.isWord(token, "ORDER") || this.isWord(token, "FROM")) {
            return { exprEnd: index, optionsStart: index, alias: null };
          }
          if (this.isWord(token, "NULLS") || this.isWord(token, "TOP") || this.isWord(token, "BOTTOM")) {
            return { exprEnd: index, optionsStart: index, alias: null };
          }
          if (this.isWord(token, "AS")) {
            const aliasToken = this.tokens[index + 1];
            const after = this.tokens[index + 2];
            const aliasOk = aliasToken
              && (aliasToken.type === "identifier" || aliasToken.type === "keyword")
              && after
              && (this.isWord(after, "NULLS") || this.isWord(after, "TOP") || this.isWord(after, "BOTTOM")
                || this.isWord(after, "WHERE") || this.isWord(after, "ORDER")
                || this.isPunct(after, ",") || this.isPunct(after, ")") || after.type === "eof");
            if (aliasOk) {
              return { exprEnd: index, optionsStart: index + 2, alias: aliasToken.value };
            }
          }
        }
        return { exprEnd: this.tokens.length - 1, optionsStart: this.tokens.length - 1, alias: null };
      }

      parseDimension() {
        const start = this.pos;
        const boundary = this.dimensionBoundary();
        const expr = this.raw(start, boundary.exprEnd).trim();
        if (!expr) {
          this.error(this.peek(), "pivot.parse.axisDim");
        }
        this.pos = boundary.optionsStart;
        let nulls = null;
        let limit = null;
        while (true) {
          if (this.peekWord("NULLS")) {
            this.next();
            if (this.peekWord("AS")) {
              this.next();
              const label = this.next();
              if (label.type !== "string") {
                this.error(label, "pivot.parse.expected", { expected: "a quoted label", found: this.describe(label) });
              }
              nulls = { mode: "label", label: label.value };
            } else if (this.peekWord("HIDE")) {
              this.next();
              nulls = { mode: "hide", label: null };
            } else if (this.peekWord("EXCLUDE")) {
              this.next();
              nulls = { mode: "exclude", label: null };
            } else {
              this.error(this.peek(), "pivot.parse.expected", { expected: "AS, HIDE or EXCLUDE", found: this.describe(this.peek()) });
            }
            continue;
          }
          if (this.peekWord("TOP") || this.peekWord("BOTTOM")) {
            const kind = String(this.next().value).toLowerCase();
            const count = this.next();
            if (count.type !== "number" || !Number.isInteger(count.value) || count.value < 0) {
              this.error(count, "pivot.parse.number");
            }
            limit = { kind, n: count.value, by: null, withinParent: false, others: null };
            if (this.peekWord("BY")) {
              this.next();
              const byStart = this.pos;
              this.takeUntil(["WITHIN", "OTHERS", "WHERE", "ORDER"], [",", ")"]);
              limit.by = this.raw(byStart, this.pos).trim();
              if (!limit.by) {
                this.error(this.peek(), "pivot.parse.aggregate");
              }
            }
            if (this.peekWord("WITHIN")) {
              this.next();
              this.expectWord("PARENT");
              limit.withinParent = true;
            }
            if (this.peekWord("OTHERS")) {
              this.next();
              if (this.peekWord("AS")) {
                this.next();
                const label = this.next();
                if (label.type !== "string") {
                  this.error(label, "pivot.parse.expected", { expected: "a quoted label", found: this.describe(label) });
                }
                limit.others = { mode: "label", label: label.value };
              } else if (this.peekWord("HIDE")) {
                this.next();
                limit.others = { mode: "hide", label: null };
              } else {
                this.error(this.peek(), "pivot.parse.expected", { expected: "AS or HIDE", found: this.describe(this.peek()) });
              }
            }
            continue;
          }
          break;
        }
        return { expr, alias: boundary.alias || null, nulls, limit };
      }

      parseOrderItems(stopPuncts) {
        const items = [];
        while (!this.atEnd() && !this.peekPunct(")")) {
          const start = this.pos;
          this.takeUntil([], stopPuncts || [",", ")"]);
          let end = this.pos;
          if (end <= start) {
            this.error(this.peek(), "pivot.parse.expected", { expected: "an expression in ORDER BY", found: this.describe(this.peek()) });
          }
          let direction = "asc";
          let nulls = null;
          if (end - start >= 2 && this.isWord(this.tokens[end - 2], "NULLS")
            && (this.isWord(this.tokens[end - 1], "FIRST") || this.isWord(this.tokens[end - 1], "LAST"))) {
            nulls = String(this.tokens[end - 1].value).toLowerCase();
            end -= 2;
          }
          if (end > start && (this.isWord(this.tokens[end - 1], "ASC") || this.isWord(this.tokens[end - 1], "DESC"))) {
            direction = String(this.tokens[end - 1].value).toLowerCase();
            end -= 1;
          }
          const expr = this.raw(start, end).trim();
          if (!expr) {
            this.error(this.tokens[start], "pivot.parse.expected", { expected: "an expression in ORDER BY", found: this.describe(this.tokens[start]) });
          }
          items.push({ expr, direction, nulls });
          if (this.peekPunct(",")) {
            this.next();
          } else {
            break;
          }
        }
        return items;
      }

      parseAxis(kind) {
        this.expectPunct("(");
        this.expectWord("SELECT");
        const dims = [];
        while (true) {
          dims.push(this.parseDimension());
          if (this.peekPunct(",")) {
            this.next();
            continue;
          }
          break;
        }
        if (this.peekWord("FROM")) {
          this.error(this.peek(), "pivot.parse.fromInsideAxis");
        }
        let where = null;
        if (this.peekWord("WHERE")) {
          this.next();
          const start = this.pos;
          this.takeUntil(["ORDER"], [")"]);
          where = this.raw(start, this.pos).trim();
          if (!where) {
            this.error(this.peek(), "pivot.parse.expected", { expected: "a predicate after WHERE", found: this.describe(this.peek()) });
          }
        }
        let orderBy = [];
        if (this.peekWord("ORDER")) {
          this.next();
          this.expectWord("BY");
          orderBy = this.parseOrderItems([",", ")"]);
        }
        this.expectPunct(")");
        return { dims, where, orderBy, kind };
      }

      parseAggregate(expr, token) {
        const tokens = new SqlLexer(expr).tokenize();
        const first = tokens[0];
        if (!first || (first.type !== "identifier" && first.type !== "keyword")) {
          this.error(token, "pivot.parse.aggregate");
        }
        const fn = String(first.value).toUpperCase();
        if (!PivotEngine.AGGREGATES[fn]) {
          throw new SqlValidationError(
            I18n.t("pivot.validation.unsupportedAggregate", { name: fn }),
            { hint: I18n.t("pivot.validation.unsupportedAggregateHint") },
          );
        }
        if (!this.isPunct(tokens[1], "(")) {
          this.error(token, "pivot.parse.aggregate");
        }
        let index = 2;
        let distinct = false;
        if (this.isWord(tokens[index], "DISTINCT")) {
          distinct = true;
          index += 1;
        }
        let star = false;
        let arg = null;
        let close = -1;
        if (this.isPunct(tokens[index], "*")) {
          star = true;
          index += 1;
          if (!this.isPunct(tokens[index], ")")) {
            this.error(token, "pivot.parse.aggregate");
          }
          close = index;
        } else {
          const argStart = index;
          let depth = 1;
          for (; index < tokens.length; index += 1) {
            if (this.isPunct(tokens[index], "(")) {
              depth += 1;
            } else if (this.isPunct(tokens[index], ")")) {
              depth -= 1;
              if (depth === 0) {
                close = index;
                break;
              }
            }
          }
          if (close < 0 || close === argStart) {
            this.error(token, "pivot.parse.aggregate");
          }
          arg = expr.slice(tokens[argStart].start, tokens[close].start).trim();
        }
        const trailing = tokens[close + 1];
        if (trailing && trailing.type !== "eof") {
          this.error(token, "pivot.parse.aggregate");
        }
        if (star && fn !== "COUNT") {
          throw new SqlValidationError(
            I18n.t("pivot.validation.starOnlyCount", { name: fn }),
            { hint: I18n.t("pivot.validation.starOnlyCountHint") },
          );
        }
        if (star && distinct) {
          throw new SqlValidationError(I18n.t("pivot.validation.distinctStar"), {});
        }
        return { expr, fn, distinct, star, arg, alias: null, show: null, fill: null, argIndex: null };
      }

      parseMeasures() {
        const measures = [];
        while (!this.atEnd() && !this.peekPunct(";")) {
          if (this.peekWord("HAVING") || this.peekWord("TOTALS") || this.peekWord("FILL") || this.peekWord("MEASURES")) {
            break;
          }
          const start = this.pos;
          this.takeUntil(["SHOW", "AS", "FILL", "HAVING", "TOTALS", "MEASURES"], [",", ";"]);
          const expr = this.raw(start, this.pos).trim();
          if (!expr) {
            this.error(this.peek(), "pivot.parse.aggregate");
          }
          const measure = this.parseAggregate(expr, this.tokens[start]);
          if (this.peekWord("SHOW")) {
            this.next();
            this.expectWord("AS");
            const modeToken = this.next();
            if (!this.isWord(modeToken, "PCT_OF")) {
              this.error(modeToken, "pivot.parse.expected", { expected: "PCT_OF", found: this.describe(modeToken) });
            }
            const part = this.next();
            const mode = String(part.value).toUpperCase();
            if (!["ROW", "COLUMN", "GRAND", "PARENT_ROW", "PARENT_COLUMN"].includes(mode)) {
              this.error(part, "pivot.parse.expected", { expected: "ROW, COLUMN, GRAND, PARENT_ROW or PARENT_COLUMN", found: this.describe(part) });
            }
            measure.show = `PCT_OF ${mode}`;
          }
          if (this.peekWord("AS")) {
            this.next();
            const alias = this.next();
            if (alias.type !== "identifier" && alias.type !== "keyword") {
              this.error(alias, "pivot.parse.expected", { expected: "a measure alias", found: this.describe(alias) });
            }
            measure.alias = alias.value;
          }
          let globalFill = false;
          if (this.peekWord("FILL")) {
            const after = this.peek(1);
            if (this.isWord(after, "EMPTY") || this.isWord(after, "NULLVALUE")) {
              globalFill = true;
            } else {
              this.next();
              measure.fill = this.parseFillValue();
            }
          }
          measures.push(measure);
          if (globalFill) {
            break;
          }
          if (this.peekPunct(",")) {
            this.next();
            continue;
          }
          break;
        }
        if (measures.length === 0) {
          this.error(this.peek(), "pivot.parse.aggregate");
        }
        return measures;
      }

      parseFillValue() {
        const token = this.next();
        if (token.type === "number" || token.type === "string") {
          return { value: token.value, defined: true };
        }
        if (this.isWord(token, "NULL")) {
          return { value: null, defined: true };
        }
        this.error(token, "pivot.parse.value");
        return { value: null, defined: false };
      }

      parseTotalOpts() {
        const opts = { position: "after", label: null, compute: "source", only: null };
        let any = false;
        while (true) {
          if (this.peekWord("POSITION")) {
            this.next();
            const token = this.next();
            if (this.isWord(token, "BEFORE")) {
              opts.position = "before";
            } else if (this.isWord(token, "AFTER")) {
              opts.position = "after";
            } else {
              this.error(token, "pivot.parse.expected", { expected: "BEFORE or AFTER", found: this.describe(token) });
            }
            any = true;
            continue;
          }
          if (this.peekWord("AS")) {
            this.next();
            const label = this.next();
            if (label.type !== "string") {
              this.error(label, "pivot.parse.expected", { expected: "a quoted label", found: this.describe(label) });
            }
            opts.label = label.value;
            any = true;
            continue;
          }
          if (this.peekWord("COMPUTE")) {
            this.next();
            const token = this.next();
            if (this.isWord(token, "SOURCE")) {
              opts.compute = "source";
            } else if (this.isWord(token, "CELLS")) {
              opts.compute = "cells";
            } else {
              this.error(token, "pivot.parse.expected", { expected: "SOURCE or CELLS", found: this.describe(token) });
            }
            any = true;
            continue;
          }
          if (this.peekWord("ONLY")) {
            this.next();
            const only = [];
            while (true) {
              if (this.peekWord("GRAND") || this.peekWord("SUBTOTAL") || this.peekWord("ROWS")
                || this.peekWord("COLUMNS") || this.peekWord("INCLUDE") || this.peekWord("EXCLUDE")
                || this.peekWord("POSITION") || this.peekWord("COMPUTE") || this.peekWord("FILL")
                || this.peekWord("MEASURES")) {
                break;
              }
              const token = this.next();
              if (token.type !== "identifier" && token.type !== "keyword") {
                this.error(token, "pivot.parse.expected", { expected: "a measure alias", found: this.describe(token) });
              }
              only.push(token.value);
              if (this.peekPunct(",")) {
                this.next();
                continue;
              }
              break;
            }
            opts.only = only;
            any = true;
            continue;
          }
          break;
        }
        return any ? opts : null;
      }

      parseTotals() {
        const totals = { mode: "none", rows: [], columns: [], hidden: "include", allOpts: null };
        if (this.peekWord("NONE")) {
          this.next();
          return totals;
        }
        if (this.peekWord("ALL")) {
          this.next();
          totals.mode = "all";
          totals.allOpts = this.parseTotalOpts();
          return totals;
        }
        totals.mode = "axes";
        let axis = null;
        while (!this.atEnd() && !this.peekPunct(";")) {
          if (this.peekWord("ROWS") || this.peekWord("COLUMNS")) {
            axis = String(this.next().value).toLowerCase();
            continue;
          }
          if (this.peekWord("INCLUDE") || this.peekWord("EXCLUDE")) {
            const token = this.next();
            this.expectWord("HIDDEN");
            totals.hidden = this.isWord(token, "INCLUDE") ? "include" : "exclude";
            break;
          }
          if (this.peekWord("FILL") || this.peekWord("MEASURES")) {
            break;
          }
          if (!axis) {
            this.error(this.peek(), "pivot.parse.expected", { expected: "ROWS or COLUMNS", found: this.describe(this.peek()) });
          }
          if (this.peekWord("GRAND")) {
            this.next();
            const opts = this.parseTotalOpts() || {};
            totals[axis].push(Object.assign({ kind: "grand", by: null }, opts));
            continue;
          }
          if (this.peekWord("SUBTOTAL")) {
            this.next();
            this.expectWord("BY");
            const by = this.next();
            if (by.type !== "identifier" && by.type !== "keyword") {
              this.error(by, "pivot.parse.expected", { expected: "a dimension", found: this.describe(by) });
            }
            const opts = this.parseTotalOpts() || {};
            totals[axis].push(Object.assign({ kind: "subtotal", by: by.value }, opts));
            continue;
          }
          this.error(this.peek(), "pivot.parse.expected", { expected: "GRAND, SUBTOTAL, INCLUDE or EXCLUDE", found: this.describe(this.peek()) });
        }
        return totals;
      }

      parseFill() {
        const fill = { empty: null, nullValue: null };
        if (this.peekWord("EMPTY") || this.peekWord("NULLVALUE")) {
          while (true) {
            if (this.peekWord("EMPTY")) {
              this.next();
              fill.empty = this.parseFillValue();
            } else if (this.peekWord("NULLVALUE")) {
              this.next();
              fill.nullValue = this.parseFillValue();
            } else {
              break;
            }
            if (this.peekPunct(",")) {
              this.next();
              continue;
            }
            break;
          }
        } else {
          const value = this.parseFillValue();
          fill.empty = value;
          fill.nullValue = value;
        }
        return fill;
      }

      parseMeasuresOn() {
        this.expectWord("MEASURES");
        this.expectWord("ON");
        const token = this.next();
        if (this.isWord(token, "ROWS")) {
          return "rows";
        }
        if (this.isWord(token, "COLUMNS")) {
          return "columns";
        }
        this.error(token, "pivot.parse.expected", { expected: "ROWS or COLUMNS", found: this.describe(token) });
        return "columns";
      }

      parseSource() {
        const start = this.pos;
        this.takeUntil(["VALUES"], []);
        const source = this.raw(start, this.pos).trim();
        if (!source) {
          this.error(this.peek(), "pivot.parse.expected", { expected: "a source after FROM", found: this.describe(this.peek()) });
        }
        return source;
      }

      parse() {
        this.expectWord("PIVOT");
        const row = this.parseAxis("row");
        this.expectWord("BY");
        const col = this.parseAxis("col");
        this.expectWord("FROM");
        const source = this.parseSource();
        this.expectWord("VALUES");
        const values = this.parseMeasures();
        let having = null;
        if (this.peekWord("HAVING")) {
          this.next();
          const start = this.pos;
          this.takeUntil(["TOTALS", "FILL", "MEASURES"], [";"]);
          having = this.raw(start, this.pos).trim();
          if (!having) {
            this.error(this.peek(), "pivot.parse.expected", { expected: "a predicate after HAVING", found: this.describe(this.peek()) });
          }
        }
        let totals = { mode: "none", rows: [], columns: [], hidden: "include", allOpts: null };
        if (this.peekWord("TOTALS")) {
          this.next();
          totals = this.parseTotals();
        }
        let fill = { empty: null, nullValue: null };
        if (this.peekWord("FILL")) {
          this.next();
          fill = this.parseFill();
        }
        let measuresOn = "columns";
        if (this.peekWord("MEASURES")) {
          measuresOn = this.parseMeasuresOn();
        }
        if (this.peekPunct(";")) {
          this.next();
        }
        if (!this.atEnd()) {
          this.error(this.peek(), "pivot.parse.expected", { expected: "the end of the query", found: this.describe(this.peek()) });
        }
        return { sql: this.sql, row, col, source, values, having, totals, fill, measuresOn };
      }
    }

    /** Runs a PIVOT query: parse, validate, translate to SELECTs, execute and
     *  build the pivot table. */
    const PivotEngine = {
      /** Aggregate functions the PIVOT post-processor knows. */
      AGGREGATES: {
        SUM: true, COUNT: true, AVG: true, MIN: true, MAX: true, MEDIAN: true, STDDEV: true,
      },

      /** Is this SQL a PIVOT query? Comments are skipped by the lexer. */
      isPivot(sql) {
        try {
          const tokens = new SqlLexer(String(sql === undefined || sql === null ? "" : sql)).tokenize();
          return tokens.length > 0 && tokens[0].type !== "eof" && String(tokens[0].value).toUpperCase() === "PIVOT";
        } catch (err) {
          return false;
        }
      },

      /** Safe entry point, mirroring SqlEngine.runSafe. */
      runSafe(sql, project, state, selections) {
        try {
          return { ok: true, result: PivotEngine.run(sql, project, state, selections) };
        } catch (err) {
          return { ok: false, error: err };
        }
      },

      /** Runs a PIVOT query and returns { columns, rows, steps, ms }. */
      run(sql, project, state, selections) {
        // The placeholders are resolved on the original PIVOT text: the
        // generated SELECTs carry literals and there is nothing left to bind.
        const resolved = PivotEngine.resolveParams(sql, project, state, selections);
        const ast = new PivotParser(resolved).parse();
        PivotEngine.validate(ast);
        const builder = new PivotBuilder(ast, project, state);
        return builder.build();
      },

      /** Columns of a PIVOT query, for tips and the insert menu. It runs the
       *  query because the columns depend on the data of the axes. */
      columnsSafe(sql, project, state, selections) {
        const outcome = PivotEngine.runSafe(sql, project, state, selections);
        return outcome.ok
          ? { ok: true, columns: outcome.result.columns }
          : { ok: false, error: outcome.error };
      },

      /** Fields that a PIVOT query returns without reading a single row: the
       *  dimensions of the row axis (and the measure column, when the
       *  measures go on the rows). The columns of the result depend on the
       *  members of the column axis, so they cannot be known without running
       *  the query; tips use this instead of paying that cost. */
      staticColumns(sql) {
        try {
          const ast = new PivotParser(sql).parse();
          PivotEngine.validate(ast);
          const columns = ast.row.dims.map((dim) => dim.alias || dim.expr);
          if (ast.measuresOn === "rows") {
            columns.push(I18n.t("pivot.measureColumn"));
          }
          return { ok: true, columns };
        } catch (err) {
          return { ok: false, error: err };
        }
      },

      /** Is the parameter at `index` the list of an IN / NOT IN? The lexer
       *  discards spaces and comments, so the token before it is the operator
       *  when the parameter is written directly after IN. */
      paramListContext(tokens, index) {
        const previous = tokens[index - 1];
        return Boolean(previous)
          && (previous.type === "keyword" || previous.type === "identifier")
          && String(previous.value).toUpperCase() === "IN";
      },

      /** Parameters of a PIVOT query for the drop-down bar. The SQL parser does
       *  not understand PIVOT, so the param tokens are read directly. */
      analyzeParams(sql, project, state) {
        const ejecucion = SqlParams.stateOf(state);
        const params = [];
        try {
          const tokens = new SqlLexer(String(sql)).tokenize();
          tokens.forEach((token, index) => {
            if (token.type !== "param") {
              return;
            }
            const info = SqlParams.describe(token.value);
            const listContext = PivotEngine.paramListContext(tokens, index);
            const base = {
              raw: token.value,
              source: info.source,
              label: info.label,
              start: token.start,
              end: token.end,
              line: token.line,
              col: token.col,
              listContext: listContext,
              header: info.label || info.source || "",
            };
            try {
              const options = SqlParams.optionsOf(token.value, project, ejecucion, listContext);
              params.push(Object.assign(base, {
                kind: options.info.kind,
                options: options.options,
                defaultIndex: options.defaultIndex,
                error: "",
                hint: "",
              }));
            } catch (err) {
              params.push(Object.assign(base, {
                kind: "invalid",
                options: [],
                defaultIndex: 0,
                error: err.message,
                hint: err.hint || "",
              }));
            }
          });
          return { ok: true, params, error: null };
        } catch (err) {
          return { ok: false, error: err, params: [] };
        }
      },

      /** SQL of a PIVOT with every {{ … }} replaced by its chosen value. The
       *  generated SELECTs then carry literals, so a selection is never bound
       *  twice or matched by position against a different SELECT. */
      resolveParams(sql, project, state, selections) {
        const text = String(sql);
        if (!text.includes("{{")) {
          return text;
        }
        const analysis = PivotEngine.analyzeParams(text, project, state);
        if (!analysis.ok) {
          throw analysis.error;
        }
        let result = "";
        let cursor = 0;
        analysis.params.forEach((param, index) => {
          if (param.error) {
            const error = new SqlValidationError(param.error, {
              hint: param.hint || "",
              snippet: sqlSnippet(text, param.line, param.col),
            });
            error.line = param.line;
            error.col = param.col;
            throw error;
          }
          let selected = selections && Number.isInteger(selections[index])
            ? selections[index]
            : param.defaultIndex;
          if (selected < 0 || selected >= param.options.length) {
            selected = param.defaultIndex;
          }
          const values = param.options[selected].values;
          let literal;
          if (param.listContext) {
            // An empty list has to stay a list: a subquery with no rows keeps
            // IN false and NOT IN true, like the empty list of the binder.
            literal = values.length > 0
              ? `(${values.map((value) => SqlParams.sqlLiteral(value)).join(", ")})`
              : "(SELECT NULL WHERE 1 = 0)";
          } else {
            literal = SqlParams.sqlLiteral(values.length > 0 ? values[0] : null);
          }
          result += text.slice(cursor, param.start) + literal;
          cursor = param.end;
        });
        return result + text.slice(cursor);
      },

      /** Semantic checks that the grammar alone cannot express. */
      validate(ast) {
        [ast.row, ast.col].forEach((axis) => {
          if (!axis.dims || axis.dims.length === 0) {
            throw new SqlValidationError(I18n.t("pivot.validation.axisEmpty"), {});
          }
          axis.dims.forEach((dim, index) => {
            if (PivotEngine.hasAggregateCall(dim.expr)) {
              throw new SqlValidationError(
                I18n.t("pivot.validation.aggregateDimension", { expression: dim.expr }),
                { hint: I18n.t("pivot.validation.aggregateDimensionHint") },
              );
            }
            if (dim.limit) {
              if (index !== axis.dims.length - 1) {
                throw new SqlValidationError(
                  I18n.t("pivot.validation.limitLast", { dimension: dim.alias || dim.expr }),
                  { hint: I18n.t("pivot.validation.limitLastHint") },
                );
              }
              if (dim.limit.withinParent && index === 0) {
                throw new SqlValidationError(
                  I18n.t("pivot.validation.withinParentFirst", { dimension: dim.alias || dim.expr }),
                  { hint: I18n.t("pivot.validation.withinParentFirstHint") },
                );
              }
              if (dim.limit.by && !PivotEngine.hasAggregateCall(dim.limit.by)) {
                throw new SqlValidationError(
                  I18n.t("pivot.validation.limitByAggregate", { expression: dim.limit.by }),
                  {},
                );
              }
            }
          });
        });
        const aliases = new Map();
        ast.values.forEach((measure) => {
          if (measure.alias) {
            const key = measure.alias.toLowerCase();
            if (aliases.has(key)) {
              throw new SqlValidationError(I18n.t("pivot.validation.duplicateMeasure", { name: measure.alias }), {});
            }
            aliases.set(key, measure);
          }
          if (measure.star && measure.fn !== "COUNT") {
            throw new SqlValidationError(I18n.t("pivot.validation.starOnlyCount", { name: measure.fn }), {});
          }
          if (measure.distinct && measure.star) {
            throw new SqlValidationError(I18n.t("pivot.validation.distinctStar"), {});
          }
        });
        const checkTotals = (axis, items) => {
          items.forEach((item) => {
            if (item.kind === "subtotal") {
              const index = PivotEngine.dimensionIndex(axis, item.by);
              if (index < 0) {
                throw new SqlValidationError(I18n.t("pivot.validation.unknownDimension", { name: item.by }), {});
              }
              if (index === axis.dims.length - 1) {
                throw new SqlValidationError(
                  I18n.t("pivot.validation.subtotalLast", { dimension: item.by }),
                  { hint: I18n.t("pivot.validation.subtotalLastHint") },
                );
              }
            }
            if (item.only) {
              item.only.forEach((name) => {
                const found = ast.values.some((measure) => PivotEngine.measureName(measure).toLowerCase() === String(name).toLowerCase());
                if (!found) {
                  throw new SqlValidationError(I18n.t("pivot.validation.onlyUnknown", { name }), {});
                }
              });
            }
            if (item.compute === "cells") {
              const allowed = item.only
                ? ast.values.filter((measure) => item.only.some((name) => String(name).toLowerCase() === PivotEngine.measureName(measure).toLowerCase()))
                : ast.values;
              allowed.forEach((measure) => {
                if (measure.show || measure.distinct || !["SUM", "COUNT", "MIN", "MAX"].includes(measure.fn)) {
                  throw new SqlValidationError(
                    I18n.t("pivot.validation.computeCells", { name: PivotEngine.measureName(measure) }),
                    { hint: I18n.t("pivot.validation.computeCellsHint") },
                  );
                }
              });
            }
          });
        };
        checkTotals(ast.row, ast.totals.rows);
        checkTotals(ast.col, ast.totals.columns);
        // TOTALS ALL carries its options once for every generated total.
        if (ast.totals.mode === "all" && ast.totals.allOpts) {
          const item = ast.totals.allOpts;
          if (item.only) {
            item.only.forEach((name) => {
              const found = ast.values.some((measure) => PivotEngine.measureName(measure).toLowerCase() === String(name).toLowerCase());
              if (!found) {
                throw new SqlValidationError(I18n.t("pivot.validation.onlyUnknown", { name }), {});
              }
            });
          }
          if (item.compute === "cells") {
            const allowed = item.only
              ? ast.values.filter((measure) => item.only.some((name) => String(name).toLowerCase() === PivotEngine.measureName(measure).toLowerCase()))
              : ast.values;
            allowed.forEach((measure) => {
              if (measure.show || measure.distinct || !["SUM", "COUNT", "MIN", "MAX"].includes(measure.fn)) {
                throw new SqlValidationError(
                  I18n.t("pivot.validation.computeCells", { name: PivotEngine.measureName(measure) }),
                  { hint: I18n.t("pivot.validation.computeCellsHint") },
                );
              }
            });
          }
        }
      },

      /** Does the expression contain an aggregate call? Dimensions are not
       *  allowed to aggregate. */
      hasAggregateCall(expr) {
        return /\b(SUM|COUNT|AVG|MIN|MAX|MEDIAN|STDDEV)\s*\(/i.test(String(expr || ""));
      },

      /** Position of a dimension in an axis, by alias or expression. */
      dimensionIndex(axis, name) {
        const wanted = String(name || "").toLowerCase();
        return axis.dims.findIndex((dim, index) => {
          const alias = dim.alias ? String(dim.alias).toLowerCase() : "";
          const expr = String(dim.expr).toLowerCase();
          return alias === wanted || expr === wanted || String(index + 1) === wanted;
        });
      },

      /** Visible name of a measure. */
      measureName(measure) {
        return measure.alias || measure.expr;
      },

      /** Key of a tuple of values for the PIVOT axes. It delegates to the SQL
       *  executor so a number and an equal numeric text build one member,
       *  exactly as =, GROUP BY and DISTINCT do. */
      keyOf(values) {
        return SqlExecutor.keyOf(values || []);
      },

      /** Key of the first `level` values of a tuple. */
      prefixKey(values, level) {
        return PivotEngine.keyOf((values || []).slice(0, level));
      },

      /** Formatted value of a dimension, honouring NULLS AS and the OTHERS
       *  sentinel. */
      formatDim(dim, value) {
        if (PivotEngine.isOthersValue(value)) {
          return I18n.t("pivot.others");
        }
        if (value === null || value === undefined) {
          return dim && dim.nulls && dim.nulls.mode === "label" && dim.nulls.label
            ? dim.nulls.label
            : I18n.t("pivot.null");
        }
        return Utils.formatValue(value);
      },

      /** Sentinel used for the synthetic OTHERS member. */
      OTHERS: { pivotOthers: true },

      isOthersValue(value) {
        return Boolean(value && typeof value === "object" && value.pivotOthers === true);
      },
    };

    /** Builds the pivot table from the detail rows and the member queries. */
    class PivotBuilder {
      constructor(ast, project, state) {
        this.ast = ast;
        this.project = project;
        this.steps = [];
        const base = state || SqlViews.newState();
        // Share stack, cache and names so views keep being cached and circular
        // views keep being detected; keep a private clock so SqlViews.materialize
        // can add the total time once.
        // Copy the caller's state so caches, cycles and script results are
        // shared, but keep a private clock for the time of this PIVOT query.
        this.ejecucion = Object.assign({}, base, { ms: 0 });
        this.detail = [];
        this.rowAxis = null;
        this.colAxis = null;
        this.enriched = [];
        this.cellMap = new Map();
      }

      /** Runs one generated SELECT and records its step. */
      query(sql, labelKey) {
        const label = I18n.t(labelKey);
        const outcome = SqlEngine.runSafe(sql, this.project, this.ejecucion);
        if (!outcome.ok) {
          const error = outcome.error;
          const message = I18n.t("pivot.runtime.queryFailed", { phase: label, message: error.message });
          const wrapped = error instanceof SqlRuntimeError
            ? new SqlRuntimeError(message, { hint: error.hint || "" })
            : new SqlValidationError(message, { hint: error.hint || "" });
          wrapped.snippet = error.snippet || "";
          throw wrapped;
        }
        this.steps.push({ label, rows: outcome.result.rows.length, ms: outcome.result.ms });
        return outcome.result;
      }

      /** SQL condition that removes the NULLs asked with NULLS EXCLUDE. */
      excludeConditions() {
        const conditions = [];
        [this.ast.row, this.ast.col].forEach((axis) => {
          axis.dims.forEach((dim) => {
            if (dim.nulls && dim.nulls.mode === "exclude") {
              conditions.push(`(${dim.expr}) IS NOT NULL`);
            }
          });
        });
        return conditions;
      }

      baseFilter() {
        const parts = [];
        if (this.ast.row.where) {
          parts.push(`(${this.ast.row.where})`);
        }
        this.excludeConditions().forEach((condition) => parts.push(condition));
        return parts.length ? parts.join(" AND ") : "";
      }

      columnFilter() {
        const parts = [];
        // The row WHERE is the base filter of the whole query: it also limits
        // which column members exist. The BY WHERE is an extra member filter.
        const base = this.baseFilter();
        if (base) {
          parts.push(`(${base})`);
        }
        if (this.ast.col.where) {
          parts.push(`(${this.ast.col.where})`);
        }
        return parts.length ? parts.join(" AND ") : "";
      }

      whereClause(filter) {
        return filter ? ` WHERE ${filter}` : "";
      }

      /** Resolves an ORDER BY expression: a dimension alias or a measure
       *  alias becomes its expression. */
      resolveOrderExpr(expr) {
        const text = String(expr).trim();
        const lower = text.toLowerCase();
        const dim = this.ast.row.dims.concat(this.ast.col.dims)
          .find((candidate) => candidate.alias && String(candidate.alias).toLowerCase() === lower);
        if (dim) {
          return dim.expr;
        }
        const measure = this.ast.values
          .find((candidate) => candidate.alias && String(candidate.alias).toLowerCase() === lower);
        return measure ? measure.expr : text;
      }

      orderSql(items) {
        return items.map((item) => {
          let text = this.resolveOrderExpr(item.expr);
          if (item.direction === "desc") {
            text += " DESC";
          } else if (item.direction === "asc") {
            text += " ASC";
          }
          if (item.nulls === "first" || item.nulls === "last") {
            text += ` NULLS ${item.nulls.toUpperCase()}`;
          }
          return text;
        }).join(", ");
      }

      /** Runs the detail SELECT: dimensions and measure arguments, with no
       *  GROUP BY. The post-processor aggregates these rows. */
      loadDetail() {
        const selects = [];
        const rowCount = this.ast.row.dims.length;
        const colCount = this.ast.col.dims.length;
        this.ast.row.dims.forEach((dim, index) => selects.push(`${dim.expr} AS __pr${index}`));
        this.ast.col.dims.forEach((dim, index) => selects.push(`${dim.expr} AS __pc${index}`));
        let argSlot = 0;
        this.ast.values.forEach((measure) => {
          if (!measure.star && measure.arg) {
            measure.argIndex = argSlot;
            selects.push(`${measure.arg} AS __pa${argSlot}`);
            argSlot += 1;
          }
        });
        const sql = `SELECT ${selects.join(", ")} FROM ${this.ast.source}${this.whereClause(this.baseFilter())}`;
        const result = this.query(sql, "pivot.step.detail");
        this.detail = result.rows.map((row) => ({
          r: row.slice(0, rowCount),
          c: row.slice(rowCount, rowCount + colCount),
          a: row.slice(rowCount + colCount),
        }));
      }

      /** Runs the SELECT that lists the column members. The WHERE of the BY
       *  axis only chooses members; it does not filter the detail rows. */
      loadColumnMembers() {
        const selects = [];
        this.ast.col.dims.forEach((dim, index) => selects.push(`${dim.expr} AS __pc${index}`));
        const rankSlots = [];
        this.ast.col.dims.forEach((dim, index) => {
          if (dim.limit) {
            const rank = dim.limit.by || this.ast.values[0].expr;
            selects.push(`${rank} AS __rank${index}`);
            rankSlots[index] = selects.length - 1;
          }
        });
        const groups = this.ast.col.dims.map((dim) => dim.expr).join(", ");
        const order = this.ast.col.orderBy.length ? ` ORDER BY ${this.orderSql(this.ast.col.orderBy)}` : "";
        const sql = `SELECT ${selects.join(", ")} FROM ${this.ast.source}${this.whereClause(this.columnFilter())} GROUP BY ${groups}${order}`;
        const result = this.query(sql, "pivot.step.columns");
        const colCount = this.ast.col.dims.length;
        return result.rows.map((row) => ({
          values: row.slice(0, colCount),
          ranks: this.ast.col.dims.map((dim, index) => (dim.limit ? row[rankSlots[index]] : null)),
          order: this.ast.col.orderBy.length > 0 ? row : null,
        }));
      }

      /** Runs the SELECT that orders the row members after aggregation. */
      loadRowOrder() {
        if (this.ast.row.orderBy.length === 0) {
          return null;
        }
        const selects = this.ast.row.dims.map((dim, index) => `${dim.expr} AS __pr${index}`);
        const groups = this.ast.row.dims.map((dim) => dim.expr).join(", ");
        const sql = `SELECT ${selects.join(", ")} FROM ${this.ast.source}${this.whereClause(this.baseFilter())} GROUP BY ${groups} ORDER BY ${this.orderSql(this.ast.row.orderBy)}`;
        const result = this.query(sql, "pivot.step.rowOrder");
        return result.rows.map((row) => row.slice(0, this.ast.row.dims.length));
      }

      /** Runs the SELECT that returns the row members that pass HAVING. */
      loadHaving() {
        if (!this.ast.having) {
          return null;
        }
        const selects = this.ast.row.dims.map((dim, index) => `${dim.expr} AS __pr${index}`);
        const groups = this.ast.row.dims.map((dim) => dim.expr).join(", ");
        const sql = `SELECT ${selects.join(", ")} FROM ${this.ast.source}${this.whereClause(this.baseFilter())} GROUP BY ${groups} HAVING ${this.ast.having}`;
        const result = this.query(sql, "pivot.step.having");
        return new Set(result.rows.map((row) => PivotEngine.keyOf(row.slice(0, this.ast.row.dims.length))));
      }

      /** Runs the SELECT that ranks the row members for TOP/BOTTOM. */
      loadRowRanks() {
        const limited = this.ast.row.dims.filter((dim) => dim.limit);
        if (limited.length === 0) {
          return null;
        }
        const selects = this.ast.row.dims.map((dim, index) => `${dim.expr} AS __pr${index}`);
        const rankIndexes = [];
        this.ast.row.dims.forEach((dim, index) => {
          if (dim.limit) {
            const rank = dim.limit.by || this.ast.values[0].expr;
            selects.push(`${rank} AS __rank${index}`);
            rankIndexes[index] = selects.length - 1;
          }
        });
        const groups = this.ast.row.dims.map((dim) => dim.expr).join(", ");
        const sql = `SELECT ${selects.join(", ")} FROM ${this.ast.source}${this.whereClause(this.baseFilter())} GROUP BY ${groups}`;
        const result = this.query(sql, "pivot.step.ranking");
        const map = new Map();
        result.rows.forEach((row) => {
          const values = row.slice(0, this.ast.row.dims.length);
          const ranks = this.ast.row.dims.map((dim, index) => (dim.limit ? row[rankIndexes[index]] : null));
          map.set(PivotEngine.keyOf(values), ranks);
        });
        return map;
      }

      /** Builds one axis: members, labels, NULL handling, TOP/OTHERS and
       *  order. `rawMembers` are { values, ranks } objects. */
      buildAxis(kind, axis, rawMembers, orderKeys, havingKeys) {
        const dims = axis.dims;
        const dimCount = dims.length;
        const rawMap = new Map();
        rawMembers.forEach((raw) => {
          const key = PivotEngine.keyOf(raw.values);
          if (!rawMap.has(key)) {
            rawMap.set(key, {
              values: raw.values.slice(),
              key,
              ranks: raw.ranks ? raw.ranks.slice() : [],
              order: raw.order || null,
              hidden: false,
              others: false,
            });
          }
        });
        const orderIndex = new Map();
        (orderKeys || []).forEach((key, index) => orderIndex.set(PivotEngine.keyOf(key), index));
        rawMap.forEach((member) => {
          member.orderIndex = orderIndex.has(member.key) ? orderIndex.get(member.key) : null;
          dims.forEach((dim, index) => {
            if (dim.nulls && dim.nulls.mode === "hide" && (member.values[index] === null || member.values[index] === undefined)) {
              member.hidden = true;
            }
          });
          if (havingKeys && !havingKeys.has(member.key)) {
            member.hidden = true;
          }
        });

        const limitDim = dims.findIndex((dim) => dim.limit);
        const members = [];
        const rawToDisplay = new Map();
        const byKey = new Map();
        const valuesByKey = new Map();
        const addMember = (member) => {
          members.push(member);
          byKey.set(member.key, member);
          valuesByKey.set(member.key, member.values);
          member.labels = dims.map((dim, index) => {
            if (member.others && index === limitDim) {
              return dim.limit.others && dim.limit.others.label
                ? dim.limit.others.label
                : I18n.t("pivot.others");
            }
            if (member.others && index > limitDim) {
              return "";
            }
            return PivotEngine.formatDim(dim, member.values[index]);
          });
        };

        if (limitDim < 0) {
          rawMap.forEach((member) => {
            const display = Object.assign({}, member, { values: member.values.slice(), labels: null });
            addMember(display);
            rawToDisplay.set(member.key, display);
          });
        } else {
          const dim = dims[limitDim];
          const groups = new Map();
          rawMap.forEach((member) => {
            const parent = dim.limit.withinParent
              ? PivotEngine.prefixKey(member.values, limitDim)
              : "";
            if (!groups.has(parent)) {
              groups.set(parent, []);
            }
            groups.get(parent).push(member);
          });
          groups.forEach((group) => {
            const sorted = group.slice().sort((a, b) => {
              const rankA = a.ranks[limitDim];
              const rankB = b.ranks[limitDim];
              const rankOrder = this.compareRank(rankA, rankB, dim.limit.kind);
              return rankOrder !== 0 ? rankOrder : this.compareMembers(dims, a.values, b.values);
            });
            const selected = sorted.slice(0, dim.limit.n);
            const rest = sorted.slice(dim.limit.n);
            selected.forEach((member) => {
              const display = {
                values: member.values.slice(),
                key: member.key,
                ranks: member.ranks.slice(),
                orderIndex: member.orderIndex,
                hidden: member.hidden,
                others: false,
              };
              addMember(display);
              rawToDisplay.set(member.key, display);
            });
            if (rest.length === 0) {
              return;
            }
            if (dim.limit.others && dim.limit.others.mode === "label") {
              const othersValues = (rest[0].values || []).slice();
              othersValues[limitDim] = PivotEngine.OTHERS;
              for (let index = limitDim + 1; index < dimCount; index += 1) {
                othersValues[index] = null;
              }
              const othersKey = PivotEngine.keyOf(othersValues);
              const display = {
                values: othersValues,
                key: othersKey,
                ranks: [],
                orderIndex: null,
                hidden: false,
                others: true,
              };
              addMember(display);
              rest.forEach((member) => rawToDisplay.set(member.key, display));
            } else {
              rest.forEach((member) => {
                const display = {
                  values: member.values.slice(),
                  key: member.key,
                  ranks: member.ranks.slice(),
                  orderIndex: member.orderIndex,
                  hidden: true,
                  others: false,
                };
                addMember(display);
                rawToDisplay.set(member.key, display);
              });
            }
          });
        }

        const visible = members.filter((member) => !member.hidden);
        visible.sort((a, b) => this.compareDisplayMembers(dims, a, b, orderKeys !== null, limitDim, axis));
        return {
          kind,
          config: axis,
          dims,
          members,
          visibleMembers: visible,
          rawToDisplay,
          byKey,
          valuesByKey,
          limitDim,
          subtotalItems: [],
          grandItem: null,
          prefixKey: (values, level) => PivotEngine.prefixKey(values, level),
          isHiddenKey: (key) => {
            const member = byKey.get(key);
            return member ? member.hidden : true;
          },
          mapRaw: (values) => {
            const rawKey = PivotEngine.keyOf(values);
            const display = rawToDisplay.get(rawKey);
            if (display) {
              return display.key;
            }
            const hiddenKey = `__hidden__${rawKey}`;
            valuesByKey.set(hiddenKey, values.slice());
            return hiddenKey;
          },
        };
      }

      compareRank(a, b, kind) {
        const aNull = a === null || a === undefined;
        const bNull = b === null || b === undefined;
        if (aNull && bNull) {
          return 0;
        }
        if (aNull) {
          return 1;
        }
        if (bNull) {
          return -1;
        }
        const comparison = SqlExecutor.compareValues(a, b);
        return kind === "bottom" ? comparison : -comparison;
      }

      compareMembers(dims, a, b) {
        for (let index = 0; index < dims.length; index += 1) {
          const va = a[index];
          const vb = b[index];
          if (va === null || va === undefined || vb === null || vb === undefined) {
            if ((va === null || va === undefined) && (vb === null || vb === undefined)) {
              continue;
            }
            return (va === null || va === undefined) ? 1 : -1;
          }
          const comparison = SqlExecutor.compareValues(va, vb);
          if (comparison !== 0) {
            return comparison;
          }
        }
        return 0;
      }

      /** Sorts visible members: explicit ORDER BY first, then ranking order,
       *  then default ascending. OTHERS always goes last in its parent. */
      compareDisplayMembers(dims, a, b, hasOrder, limitDim, axis) {
        if (limitDim >= 0) {
          const parentOrder = this.compareMembers(
            dims.slice(0, limitDim),
            a.values.slice(0, limitDim),
            b.values.slice(0, limitDim),
          );
          if (parentOrder !== 0) {
            return parentOrder;
          }
          if (a.others !== b.others) {
            return a.others ? 1 : -1;
          }
          if (hasOrder && a.orderIndex !== null && b.orderIndex !== null && a.orderIndex !== b.orderIndex) {
            return a.orderIndex - b.orderIndex;
          }
          const rankOrder = this.compareRank(a.ranks[limitDim], b.ranks[limitDim], dims[limitDim].limit.kind);
          if (rankOrder !== 0) {
            return rankOrder;
          }
        } else if (hasOrder) {
          if (a.orderIndex !== null && b.orderIndex !== null) {
            return a.orderIndex - b.orderIndex;
          }
          if (a.orderIndex !== null) {
            return -1;
          }
          if (b.orderIndex !== null) {
            return 1;
          }
        }
        return this.compareMembers(dims, a.values, b.values);
      }

      /** Expands TOTALS ALL / axes into a flat list of total items per axis. */
      prepareTotals(axisName, axis) {
        const output = [];
        const totals = this.ast.totals;
        if (totals.mode === "none") {
          return output;
        }
        if (totals.mode === "all") {
          const defaults = { position: "after", label: null, compute: "source", only: null };
          const base = totals.allOpts || {};
          for (let index = 0; index < axis.dims.length - 1; index += 1) {
            output.push(Object.assign({}, defaults, {
              kind: "subtotal",
              by: axis.dims[index].alias || axis.dims[index].expr,
            }, base));
          }
          output.push(Object.assign({}, defaults, { kind: "grand", by: null }, base));
          return output;
        }
        const source = axisName === "row" ? totals.rows : totals.columns;
        return source.map((item) => Object.assign({
          position: "after",
          label: null,
          compute: "source",
          only: null,
        }, item));
      }

      /** Adds the total configuration to an axis object. */
      attachTotals(axisObject, axisName) {
        const items = this.prepareTotals(axisName, axisObject.config);
        const subtotals = [];
        let grand = null;
        items.forEach((item) => {
          if (item.kind === "grand") {
            if (!grand) {
              grand = item;
            }
            return;
          }
          const index = PivotEngine.dimensionIndex(axisObject.config, item.by);
          if (index < 0 || index >= axisObject.dims.length - 1) {
            return;
          }
          const level = index + 1;
          if (!subtotals.some((candidate) => candidate.level === level)) {
            subtotals.push({ level, item });
          }
        });
        subtotals.sort((a, b) => a.level - b.level);
        axisObject.subtotalItems = subtotals;
        axisObject.grandItem = grand;
      }

      /** Group members by the first `level` values, preserving their order. */
      groupByPrefix(members, level) {
        const groups = new Map();
        members.forEach((member) => {
          const key = PivotEngine.prefixKey(member.values, level);
          if (!groups.has(key)) {
            groups.set(key, []);
          }
          groups.get(key).push(member);
        });
        return Array.from(groups.values());
      }

      /** Label of a total. `{value}` is the member of the level and `{dim}` its
       *  dimension name. */
      totalLabel(item, kind, dims, values, level) {
        const dim = level > 0 ? dims[level - 1] : null;
        const value = level > 0 ? PivotEngine.formatDim(dim, values[level - 1]) : "";
        const dimName = dim ? (dim.alias || dim.expr) : "";
        if (item && item.label) {
          return String(item.label)
            .replace(/\{value\}/g, value)
            .replace(/\{dim\}/g, dimName);
        }
        if (kind === "grand") {
          return I18n.t("pivot.total.grand");
        }
        const base = I18n.t("pivot.total.subtotal");
        return value ? `${value} ${base}` : base;
      }

      /** Row descriptors: leaves, subtotal rows and the grand total row. */
      buildRowSpecs(axisObject) {
        const dims = axisObject.dims;
        const specs = [];
        const grand = axisObject.grandItem;
        const addGrand = () => specs.push({
          kind: "grand",
          cells: this.grandCells(dims.length, grand, dims),
          item: grand,
          measureIndex: null,
        });
        if (grand && grand.position === "before") {
          addGrand();
        }
        const subtotalByLevel = new Map(axisObject.subtotalItems.map((entry) => [entry.level, entry.item]));
        const render = (level, members) => {
          if (level > dims.length) {
            return;
          }
          this.groupByPrefix(members, level).forEach((group) => {
            const item = subtotalByLevel.get(level) || null;
            if (item && item.position === "before") {
              specs.push(this.subtotalRowSpec(level, group, item, dims));
            }
            if (level === dims.length) {
              group.forEach((member) => specs.push({
                kind: "leaf",
                key: member.key,
                cells: member.labels.slice(),
                member,
                item: null,
                measureIndex: null,
              }));
            } else {
              render(level + 1, group);
            }
            if (item && item.position === "after") {
              specs.push(this.subtotalRowSpec(level, group, item, dims));
            }
          });
        };
        render(1, axisObject.visibleMembers);
        if (grand && grand.position !== "before") {
          addGrand();
        }
        return specs;
      }

      grandCells(level, item, dims) {
        const label = this.totalLabel(item, "grand", dims, [], 0);
        const cells = [label];
        for (let index = 1; index < dims.length; index += 1) {
          cells.push("");
        }
        return cells;
      }

      subtotalRowSpec(level, group, item, dims) {
        const values = group[0] ? group[0].values : [];
        const cells = [];
        for (let index = 0; index < level - 1; index += 1) {
          cells.push(PivotEngine.formatDim(dims[index], values[index]));
        }
        cells.push(this.totalLabel(item, "subtotal", dims, values, level));
        for (let index = level; index < dims.length; index += 1) {
          cells.push("");
        }
        return {
          kind: "subtotal",
          cells,
          item,
          level,
          prefix: PivotEngine.prefixKey(values, level),
          measureIndex: null,
        };
      }

      /** Column descriptors: leaves, subtotal columns and the grand total. */
      buildColSpecs(axisObject) {
        const dims = axisObject.dims;
        const specs = [];
        const grand = axisObject.grandItem;
        const addGrand = () => specs.push({
          kind: "grand",
          key: "__grand",
          label: this.totalLabel(grand, "grand", dims, [], 0),
          item: grand,
        });
        if (grand && grand.position === "before") {
          addGrand();
        }
        const subtotalByLevel = new Map(axisObject.subtotalItems.map((entry) => [entry.level, entry.item]));
        const render = (level, members) => {
          if (level > dims.length) {
            return;
          }
          this.groupByPrefix(members, level).forEach((group) => {
            const item = subtotalByLevel.get(level) || null;
            if (item && item.position === "before") {
              specs.push(this.subtotalColSpec(level, group, item, dims));
            }
            if (level === dims.length) {
              group.forEach((member) => specs.push({
                kind: "leaf",
                key: member.key,
                label: member.labels.join(" · "),
                member,
                item: null,
              }));
            } else {
              render(level + 1, group);
            }
            if (item && item.position === "after") {
              specs.push(this.subtotalColSpec(level, group, item, dims));
            }
          });
        };
        render(1, axisObject.visibleMembers);
        if (grand && grand.position !== "before") {
          addGrand();
        }
        return specs;
      }

      subtotalColSpec(level, group, item, dims) {
        const values = group[0] ? group[0].values : [];
        const parentLabels = [];
        for (let index = 0; index < level; index += 1) {
          parentLabels.push(PivotEngine.formatDim(dims[index], values[index]));
        }
        return {
          kind: "subtotal",
          key: `__subtotal__${PivotEngine.prefixKey(values, level)}`,
          label: this.totalLabel(item, "subtotal", dims, values, level),
          prefix: PivotEngine.prefixKey(values, level),
          level,
          item,
        };
      }

      /** Builds the enriched detail rows: each row carries the display key of
       *  its row and column members and whether each one is hidden. */
      enrich() {
        this.enriched = this.detail.map((row) => {
          const rowKey = this.rowAxis.mapRaw(row.r);
          const colKey = this.colAxis.mapRaw(row.c);
          return Object.assign({}, row, {
            rowKey,
            colKey,
            rowHidden: this.rowAxis.isHiddenKey(rowKey),
            colHidden: this.colAxis.isHiddenKey(colKey),
          });
        });
      }

      /** Raw values of the cells of the visible leaves. */
      buildCellMap() {
        const rows = new Map();
        this.enriched.forEach((row) => {
          if (!rows.has(row.rowKey)) {
            rows.set(row.rowKey, new Map());
          }
          const cols = rows.get(row.rowKey);
          if (!cols.has(row.colKey)) {
            cols.set(row.colKey, []);
          }
          cols.get(row.colKey).push(row);
        });
        this.cellIndex = rows;
        this.cellMap = new Map();
        this.rowAxis.visibleMembers.forEach((rowMember) => {
          this.colAxis.visibleMembers.forEach((colMember) => {
            const bucket = rows.get(rowMember.key) && rows.get(rowMember.key).get(colMember.key);
            const key = `${rowMember.key}\u0000${colMember.key}`;
            this.cellMap.set(key, {
              rows: bucket || [],
              empty: !bucket || bucket.length === 0,
            });
          });
        });
      }

      cellBucket(rowKey, colKey) {
        return this.cellMap.get(`${rowKey}\u0000${colKey}`) || { rows: [], empty: true };
      }

      /** Aggregates one measure over a list of enriched rows. */
      measureValue(rows, measure) {
        if (measure.star) {
          return rows.length;
        }
        let values = rows
          .map((row) => (measure.argIndex === null ? null : row.a[measure.argIndex]))
          .filter((value) => value !== null && value !== undefined);
        if (measure.distinct) {
          const seen = new Set();
          values = values.filter((value) => {
            const key = SqlExecutor.keyOf([value]);
            if (seen.has(key)) {
              return false;
            }
            seen.add(key);
            return true;
          });
        }
        if (measure.fn === "COUNT") {
          return values.length;
        }
        if (values.length === 0) {
          return null;
        }
        if (measure.fn === "MIN" || measure.fn === "MAX") {
          return values.reduce((best, value) => {
            const comparison = SqlExecutor.compareValues(value, best);
            if (measure.fn === "MIN") {
              return comparison < 0 ? value : best;
            }
            return comparison > 0 ? value : best;
          });
        }
        const numbers = values.map((value) => SqlExecutor.coerceNumber(value, measure.fn));
        if (measure.fn === "MEDIAN") {
          const sorted = numbers.slice().sort((a, b) => a - b);
          const middle = Math.floor(sorted.length / 2);
          return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
        }
        if (measure.fn === "STDDEV") {
          const mean = numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
          const variance = numbers.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / numbers.length;
          return Math.sqrt(variance);
        }
        const total = numbers.reduce((sum, value) => sum + value, 0);
        return measure.fn === "AVG" ? total / numbers.length : total;
      }

      /** Rows that belong to a row/column scope. With EXCLUDE HIDDEN, the
       *  hidden members of both axes are left out. */
      scopeRows(rowSpec, colSpec) {
        const includeHidden = this.ast.totals.hidden !== "exclude";
        return this.enriched.filter((row) => {
          if (!includeHidden && (row.rowHidden || row.colHidden)) {
            return false;
          }
          if (rowSpec.kind === "leaf" && row.rowKey !== rowSpec.key) {
            return false;
          }
          if (rowSpec.kind === "subtotal" && PivotEngine.prefixKey(row.r, rowSpec.level) !== rowSpec.prefix) {
            return false;
          }
          if (colSpec.kind === "leaf" && row.colKey !== colSpec.key) {
            return false;
          }
          if (colSpec.kind === "subtotal" && PivotEngine.prefixKey(row.c, colSpec.level) !== colSpec.prefix) {
            return false;
          }
          return true;
        });
      }

      /** Computes a total from the visible cells (COMPUTE CELLS). */
      computeCells(rowSpec, colSpec, measure) {
        const rowMembers = this.rowAxis.visibleMembers.filter((member) => {
          if (rowSpec.kind === "leaf") {
            return member.key === rowSpec.key;
          }
          if (rowSpec.kind === "subtotal") {
            return PivotEngine.prefixKey(member.values, rowSpec.level) === rowSpec.prefix;
          }
          return true;
        });
        const colMembers = this.colAxis.visibleMembers.filter((member) => {
          if (colSpec.kind === "leaf") {
            return member.key === colSpec.key;
          }
          if (colSpec.kind === "subtotal") {
            return PivotEngine.prefixKey(member.values, colSpec.level) === colSpec.prefix;
          }
          return true;
        });
        const values = [];
        rowMembers.forEach((rowMember) => {
          colMembers.forEach((colMember) => {
            const bucket = this.cellBucket(rowMember.key, colMember.key);
            if (!bucket.empty) {
              const value = this.measureValue(bucket.rows, measure);
              if (value !== null && value !== undefined) {
                values.push(value);
              }
            }
          });
        });
        if (values.length === 0) {
          return measure.fn === "COUNT" ? 0 : null;
        }
        if (measure.fn === "COUNT" || measure.fn === "SUM") {
          return values.reduce((sum, value) => sum + Number(value), 0);
        }
        return values.reduce((best, value) => {
          const comparison = SqlExecutor.compareValues(value, best);
          if (measure.fn === "MIN") {
            return comparison < 0 ? value : best;
          }
          return comparison > 0 ? value : best;
        });
      }

      /** Measure value of a cell or of a total. */
      cellValue(rowSpec, colSpec, measure) {
        if (rowSpec.item && rowSpec.item.only && !this.onlyAllows(rowSpec.item, measure)) {
          return { value: null, empty: false, allowed: false };
        }
        if (colSpec.item && colSpec.item.only && !this.onlyAllows(colSpec.item, measure)) {
          return { value: null, empty: false, allowed: false };
        }
        if (rowSpec.kind === "leaf" && colSpec.kind === "leaf") {
          const bucket = this.cellBucket(rowSpec.key, colSpec.key);
          return { value: this.measureValue(bucket.rows, measure), empty: bucket.empty, allowed: true };
        }
        if ((rowSpec.item && rowSpec.item.compute === "cells") || (colSpec.item && colSpec.item.compute === "cells")) {
          return { value: this.computeCells(rowSpec, colSpec, measure), empty: false, allowed: true };
        }
        const rows = this.scopeRows(rowSpec, colSpec);
        return { value: this.measureValue(rows, measure), empty: rows.length === 0, allowed: true };
      }

      onlyAllows(item, measure) {
        if (!item || !item.only) {
          return true;
        }
        const name = PivotEngine.measureName(measure).toLowerCase();
        return item.only.some((candidate) => String(candidate).toLowerCase() === name);
      }

      /** Denominator of a percentage measure. */
      percentDenominator(rowSpec, colSpec, measure) {
        const mode = measure.show;
        if (mode === "PCT_OF ROW") {
          return this.measureValue(this.scopeRows(rowSpec, { kind: "grand" }), measure);
        }
        if (mode === "PCT_OF COLUMN") {
          return this.measureValue(this.scopeRows({ kind: "grand" }, colSpec), measure);
        }
        if (mode === "PCT_OF GRAND") {
          return this.measureValue(this.scopeRows({ kind: "grand" }, { kind: "grand" }), measure);
        }
        if (mode === "PCT_OF PARENT_ROW") {
          let level = 0;
          this.rowAxis.subtotalItems.forEach((entry) => {
            if (entry.level < (rowSpec.level || this.rowAxis.dims.length) && entry.level > level) {
              level = entry.level;
            }
          });
          if (level > 0) {
            const values = rowSpec.kind === "subtotal" ? this.rowPrefixValues(rowSpec) : this.rowMemberValues(rowSpec);
            const prefix = PivotEngine.prefixKey(values, level);
            return this.measureValue(this.scopeRows({ kind: "subtotal", level, prefix }, { kind: "grand" }), measure);
          }
          return this.measureValue(this.scopeRows({ kind: "grand" }, { kind: "grand" }), measure);
        }
        if (mode === "PCT_OF PARENT_COLUMN") {
          let level = 0;
          this.colAxis.subtotalItems.forEach((entry) => {
            if (entry.level < (colSpec.level || this.colAxis.dims.length) && entry.level > level) {
              level = entry.level;
            }
          });
          if (level > 0) {
            const values = colSpec.kind === "subtotal" ? this.colPrefixValues(colSpec) : this.colMemberValues(colSpec);
            const prefix = PivotEngine.prefixKey(values, level);
            return this.measureValue(this.scopeRows({ kind: "grand" }, { kind: "subtotal", level, prefix }), measure);
          }
          return this.measureValue(this.scopeRows({ kind: "grand" }, { kind: "grand" }), measure);
        }
        return null;
      }

      rowPrefixValues(spec) {
        const member = this.rowAxis.visibleMembers.find((candidate) => PivotEngine.prefixKey(candidate.values, spec.level) === spec.prefix);
        return member ? member.values : [];
      }

      rowMemberValues(spec) {
        const member = this.rowAxis.byKey.get(spec.key);
        return member ? member.values : [];
      }

      colPrefixValues(spec) {
        const member = this.colAxis.visibleMembers.find((candidate) => PivotEngine.prefixKey(candidate.values, spec.level) === spec.prefix);
        return member ? member.values : [];
      }

      colMemberValues(spec) {
        const member = this.colAxis.byKey.get(spec.key);
        return member ? member.values : [];
      }

      /** Applies the FILL priority: measure, global, default. */
      filled(value, empty, measure) {
        if (empty) {
          if (measure.fill && measure.fill.defined) {
            return measure.fill.value;
          }
          if (this.ast.fill.empty && this.ast.fill.empty.defined) {
            return this.ast.fill.empty.value;
          }
          return measure.fn === "COUNT" ? 0 : null;
        }
        if (value === null || value === undefined) {
          if (measure.fill && measure.fill.defined) {
            return measure.fill.value;
          }
          if (this.ast.fill.nullValue && this.ast.fill.nullValue.defined) {
            return this.ast.fill.nullValue.value;
          }
          return null;
        }
        return value;
      }

      /** Final columns and rows of the pivot table. */
      buildLayout(rowSpecs, colSpecs) {
        const measures = this.ast.values;
        const columnsMode = this.ast.measuresOn !== "rows";
        const rowHeaders = this.ast.row.dims.map((dim) => dim.alias || dim.expr);
        if (!columnsMode) {
          rowHeaders.push(I18n.t("pivot.measureColumn"));
        }
        const columns = [];
        const columnSpecs = [];
        if (columnsMode) {
          colSpecs.forEach((spec) => {
            measures.forEach((measure, index) => {
              if (spec.item && spec.item.only && !this.onlyAllows(spec.item, measure)) {
                return;
              }
              const suffix = measures.length > 1 ? ` ${PivotEngine.measureName(measure)}` : "";
              columnSpecs.push({
                source: spec,
                measureIndex: index,
                label: `${spec.label}${suffix}`,
              });
            });
          });
        } else {
          colSpecs.forEach((spec) => columnSpecs.push({
            source: spec,
            measureIndex: null,
            label: spec.label,
          }));
        }
        if (columnSpecs.length === 0) {
          return { columns: this.uniqueHeaders(rowHeaders), rows: [] };
        }
        const headers = rowHeaders.concat(columnSpecs.map((spec) => spec.label));
        const rows = [];
        rowSpecs.forEach((rowSpec) => {
          if (columnsMode) {
            const values = rowSpec.cells.slice();
            columnSpecs.forEach((columnSpec) => {
              const measure = measures[columnSpec.measureIndex];
              values.push(this.renderCell(rowSpec, columnSpec.source, measure));
            });
            rows.push(values);
          } else {
            measures.forEach((measure, measureIndex) => {
              const values = rowSpec.cells.concat([PivotEngine.measureName(measure)]);
              columnSpecs.forEach((columnSpec) => {
                values.push(this.renderCell(rowSpec, columnSpec.source, measure));
              });
              rows.push(values);
            });
          }
        });
        return { columns: this.uniqueHeaders(headers), rows };
      }

      renderCell(rowSpec, colSpec, measure) {
        const total = rowSpec.kind !== "leaf" || colSpec.kind !== "leaf";
        const computed = this.cellValue(rowSpec, colSpec, measure);
        if (!computed.allowed) {
          return null;
        }
        let value = computed.value;
        if (measure.show) {
          if (total) {
            return null;
          }
          if (value === null || value === undefined) {
            return this.filled(null, computed.empty, measure);
          }
          const denominator = this.percentDenominator(rowSpec, colSpec, measure);
          if (denominator === null || denominator === undefined || denominator === 0) {
            return this.filled(null, computed.empty, measure);
          }
          value = Math.round((value / denominator) * 10000) / 10000;
          return this.filled(value, computed.empty, measure);
        }
        return this.filled(value, computed.empty, measure);
      }

      uniqueHeaders(headers) {
        const seen = new Map();
        return headers.map((header) => {
          const text = String(header);
          const count = seen.get(text) || 0;
          seen.set(text, count + 1);
          return count === 0 ? text : `${text} (${count + 1})`;
        });
      }

      /** Runs the whole pipeline and returns the standard result object. */
      build() {
        const startedAt = performance.now();
        this.loadDetail();
        const colRaw = this.loadColumnMembers();
        const rowOrder = this.loadRowOrder();
        const having = this.loadHaving();
        const rowRanks = this.loadRowRanks();

        const rowRaw = [];
        const seenRows = new Set();
        this.detail.forEach((row) => {
          const key = PivotEngine.keyOf(row.r);
          if (!seenRows.has(key)) {
            seenRows.add(key);
            const ranks = rowRanks && rowRanks.get(key) ? rowRanks.get(key) : [];
            rowRaw.push({ values: row.r, ranks, order: null });
          }
        });
        this.rowAxis = this.buildAxis("row", this.ast.row, rowRaw, rowOrder, having);
        this.colAxis = this.buildAxis("col", this.ast.col, colRaw, this.ast.col.orderBy.length ? colRaw.map((member) => member.values) : null, null);
        this.attachTotals(this.rowAxis, "row");
        this.attachTotals(this.colAxis, "col");
        this.enrich();
        this.buildCellMap();

        const rowSpecs = this.buildRowSpecs(this.rowAxis);
        const colSpecs = this.buildColSpecs(this.colAxis);
        const layout = this.buildLayout(rowSpecs, colSpecs);
        const buildMs = performance.now() - startedAt;
        this.steps.push({
          label: I18n.t("pivot.step.build"),
          rows: layout.rows.length,
          ms: Math.round(buildMs * 1000) / 1000,
        });
        return {
          columns: layout.columns,
          rows: layout.rows,
          steps: this.steps,
          ms: Math.round((this.ejecucion.ms + buildMs) * 1000) / 1000,
        };
      }
    }


    /* --- 5.6b Parameters ({{ … }}) --------------------------------------- */

    /** Parameters of the queries and of the scripts. A placeholder written
     *  «{{ … }}» inside the SQL of a query or the JavaScript of a script is
     *  one parameter; its content says where the values offered by the
     *  drop-down come from:
     *    · a range of whole numbers:      {{ 1..100 }}
     *    · a SELECT over the project:     {{ SELECT id, descripcion FROM … }}
     *    · an existing table, query or script: {{ consulta_de_referencia }}
     *  The chosen value is what the parameter is worth when the query or the
     *  script runs. With no choice (tests, views, scripts that read it) the
     *  first option is used, so a parameterised query keeps working on its
     *  own. The selections belong to the interface: they are not written in
     *  the project. */
    const SqlParams = {
      /** Whole numbers an integer range may offer: the drop-down would choke
       *  with thousands of options. */
      MAX_RANGE_VALUES: 1000,

      /** Rows a parameter source may return before the drop-down is refused. */
      MAX_SOURCE_VALUES: 2000,

      /** Longest label of an option. */
      MAX_LABEL_LENGTH: 120,

      /** Content of a placeholder that is a range of whole numbers. */
      RANGE: /^\s*(-?\d+)\s*\.\.\s*(-?\d+)\s*$/,

      /** Reads the content of a placeholder: which kind it is, its source and
       *  its optional label. The label is written after a single bar:
       *  «1..10 | distancia». */
      describe(raw) {
        const content = String(raw === undefined || raw === null ? "" : raw).trim();
        const parts = SqlParams.splitLabel(content);
        const text = parts.source;
        const label = parts.label;
        if (text === "") {
          return { kind: "invalid", raw: content, source: text, label: label };
        }
        const range = SqlParams.RANGE.exec(text);
        if (range) {
          return {
            kind: "range",
            raw: content,
            source: text,
            label: label,
            from: Number(range[1]),
            to: Number(range[2]),
          };
        }
        if (/^select\b/i.test(text)) {
          return { kind: "subquery", raw: content, source: text, label: label, sql: text };
        }
        let name = text;
        const bracket = /^\[(.*)\]$/.exec(text);
        if (bracket) {
          name = bracket[1].trim();
        }
        return name === ""
          ? { kind: "invalid", raw: content, source: text, label: label }
          : { kind: "reference", raw: content, source: text, label: label, name: name };
      },

      /** Splits the content of a parameter into its source and its label.
       *  The separator is the first single «|» outside strings, bracketed
       *  names and comments; the «||» of the SQL is concatenation and never
       *  separates. A parameter without a bar has no label. */
      splitLabel(content) {
        const text = String(content);
        let quote = null;
        let bracket = false;
        let lineComment = false;
        let blockComment = false;
        for (let index = 0; index < text.length; index += 1) {
          const char = text[index];
          if (lineComment) {
            if (char === "\n") {
              lineComment = false;
            }
            continue;
          }
          if (blockComment) {
            if (char === "*" && text[index + 1] === "/") {
              blockComment = false;
              index += 1;
            }
            continue;
          }
          if (quote) {
            if (char === quote) {
              if (text[index + 1] === quote) {
                index += 1;
              } else {
                quote = null;
              }
            }
            continue;
          }
          if (bracket) {
            if (char === "]") {
              bracket = false;
            }
            continue;
          }
          if (char === "'" || char === "\"") {
            quote = char;
            continue;
          }
          if (char === "[") {
            bracket = true;
            continue;
          }
          if (char === "-" && text[index + 1] === "-") {
            lineComment = true;
            index += 1;
            continue;
          }
          if (char === "/" && text[index + 1] === "*") {
            blockComment = true;
            index += 1;
            continue;
          }
          if (char === "|") {
            if (text[index + 1] === "|") {
              index += 1;
              continue;
            }
            return {
              source: text.slice(0, index).trim(),
              label: text.slice(index + 1).trim(),
            };
          }
        }
        return { source: text.trim(), label: "" };
      },

      /** AST node of a parameter token, ready to be bound. */
      node(token) {
        return {
          type: "param",
          raw: token.value,
          start: token.start,
          end: token.end,
          line: token.line,
          col: token.col,
        };
      },

      /** Run state of the engine with the data of the parameters. */
      stateOf(state) {
        const ejecucion = state || SqlViews.newState();
        if (!Array.isArray(ejecucion.paramStack)) {
          ejecucion.paramStack = [];
        }
        return ejecucion;
      },

      /** Validation error of a parameter: message and hint from the language
       *  dictionary. */
      error(key, params) {
        return new SqlValidationError(
          I18n.t(key, params),
          { hint: I18n.t(`${key}Hint`, params) },
        );
      },

      /** Puts the position of the placeholder in an error that has none, so
       *  the panel can underline it in the original SQL. */
      position(error, node, sql) {
        if (!error || typeof error !== "object" || !node) {
          return error;
        }
        if (error.line === undefined && node.line !== undefined) {
          error.line = node.line;
          error.col = node.col;
          if (sql) {
            error.snippet = sqlSnippet(sql, node.line, node.col);
          }
        }
        return error;
      },

      /** Signature of a value: two options with the same value are one. */
      valueKey(value) {
        return `${typeof value}\u0000${JSON.stringify(value)}`;
      },

      /** Label of an option built from the columns of a row of the source:
       *  the value comes from the first column and the rest explains it. */
      rowLabel(row) {
        return (row || []).map((value) => Utils.formatValue(value)).join(" · ");
      },

      /** Label shortened to what the drop-down can show. */
      shortLabel(label) {
        const text = String(label === undefined || label === null ? "" : label);
        return text.length > SqlParams.MAX_LABEL_LENGTH
          ? `${text.slice(0, SqlParams.MAX_LABEL_LENGTH - 1)}…`
          : text;
      },

      /** Name looked up in the project, in the order the SQL uses: table
       *  first, then query, then script. */
      findSource(project, name, raw) {
        const resolved = ProjectGraph.resolveSqlSource(project, name);
        if (!resolved) {
          throw SqlParams.error("params.unknownSource", { raw: raw, name: name });
        }
        return resolved;
      },

      /** A table read as a parameter source: the values of its columns, with
       *  the type of each field already applied. */
      tableResult(project, name) {
        const table = (project.tables || []).find((candidate) => candidate.name === name);
        const columns = table.fields.map((field) => field.name);
        const rows = table.rows.map((row) => table.fields.map((field) => {
          const value = row[field.name];
          return field.type ? Model.convertValue(value, field.type) : (value === undefined ? null : value);
        }));
        return { columns: columns, rows: rows };
      },

      /** Result of the source of a parameter: a table, a query, a script or
       *  the SELECT written in the placeholder. Errors name the parameter. */
      sourceResult(info, project, state) {
        const ejecucion = SqlParams.stateOf(state);
        if (info.kind === "subquery") {
          const outcome = SqlEngine.runSafe(info.sql, project, ejecucion);
          if (!outcome.ok) {
            throw new SqlValidationError(
              I18n.t("params.sourceError", { raw: info.raw, message: outcome.error.message }),
              { hint: outcome.error.hint || I18n.t("params.sourceErrorHint") },
            );
          }
          return outcome.result;
        }
        const resolved = SqlParams.findSource(project, info.name, info.raw);
        const key = `${resolved.kind}\u0000${resolved.name.toLowerCase()}`;
        if (ejecucion.paramStack.includes(key)) {
          throw SqlParams.error("params.circular", { raw: info.raw, name: resolved.name });
        }
        ejecucion.paramStack.push(key);
        try {
          if (resolved.kind === "table") {
            return SqlParams.tableResult(project, resolved.name);
          }
          if (resolved.kind === "query") {
            const query = (project.queries || []).find((candidate) => candidate.name === resolved.name);
            const outcome = SqlEngine.runSafe(query.sql, project, ejecucion);
            if (!outcome.ok) {
              throw new SqlValidationError(
                I18n.t("params.sourceError", { raw: info.raw, message: outcome.error.message }),
                { hint: outcome.error.hint || I18n.t("params.sourceErrorHint") },
              );
            }
            return outcome.result;
          }
          const script = Model.findScript(project, resolved.name);
          const outcome = ScriptRunner.executeSync(script, project, ejecucion);
          if (!outcome.ok) {
            throw new SqlValidationError(
              I18n.t("params.sourceError", { raw: info.raw, message: outcome.error.message }),
              { hint: outcome.error.hint || I18n.t("params.sourceErrorHint") },
            );
          }
          return outcome.result;
        } finally {
          ejecucion.paramStack.pop();
        }
      },

      /** Options of a parameter and the default one. `listContext` is true
       *  when the parameter stands for the list of an IN / NOT IN: it then
       *  offers, whole, every value of the source. */
      optionsOf(raw, project, state, listContext) {
        const info = SqlParams.describe(raw);
        if (info.kind === "invalid") {
          throw SqlParams.error("params.invalid", { raw: info.raw });
        }
        if (info.kind === "range") {
          const count = Math.abs(info.to - info.from) + 1;
          if (count > SqlParams.MAX_RANGE_VALUES) {
            throw SqlParams.error("params.rangeTooBig", {
              raw: info.raw, count: count, max: SqlParams.MAX_RANGE_VALUES,
            });
          }
          const options = [];
          const step = info.to >= info.from ? 1 : -1;
          for (let value = info.from; step > 0 ? value <= info.to : value >= info.to; value += step) {
            options.push({ label: String(value), values: [value] });
          }
          return { info: info, options: options, defaultIndex: 0 };
        }
        const result = SqlParams.sourceResult(info, project, state);
        const rows = result.rows || [];
        if (rows.length > SqlParams.MAX_SOURCE_VALUES) {
          throw SqlParams.error("params.tooManyValues", {
            raw: info.raw, count: rows.length, max: SqlParams.MAX_SOURCE_VALUES,
          });
        }
        const values = [];
        const labels = [];
        const seen = new Set();
        rows.forEach((row) => {
          const value = row.length > 0 ? row[0] : null;
          // A null never matches and is no use in a filter.
          if (value === null) {
            return;
          }
          const key = SqlParams.valueKey(value);
          if (seen.has(key)) {
            return;
          }
          seen.add(key);
          values.push(value);
          labels.push(SqlParams.shortLabel(SqlParams.rowLabel(row)));
        });
        const options = values.map((value, index) => ({
          label: labels[index],
          values: [value],
        }));
        if (listContext && options.length > 1) {
          options.unshift({
            label: I18n.t("params.allOption", { count: options.length }),
            values: values.slice(),
          });
          return { info: info, options: options, defaultIndex: 0 };
        }
        if (options.length === 0) {
          if (listContext) {
            // An empty list matches nothing (and NOT IN matches every row).
            return {
              info: info,
              options: [{ label: I18n.t("params.emptyOption"), values: [] }],
              defaultIndex: 0,
            };
          }
          throw SqlParams.error("params.noValues", { raw: info.raw });
        }
        return { info: info, options: options, defaultIndex: 0 };
      },

      /** Parameters of an AST, in the order they are written, with the mark
       *  of those that stand for the list of an IN. */
      collect(ast) {
        const found = [];
        const visit = (value, parent) => {
          if (value === null || typeof value !== "object") {
            return;
          }
          if (Array.isArray(value)) {
            value.forEach((item) => visit(item, parent));
            return;
          }
          if (value.type === "param") {
            found.push({
              node: value,
              parent: parent || null,
              listContext: Boolean(parent && parent.type === "in" && parent.param === value),
            });
            return;
          }
          Object.keys(value).forEach((key) => {
            if (value[key] !== null && typeof value[key] === "object") {
              visit(value[key], value);
            }
          });
        };
        visit(ast, null);
        found.sort((left, right) => (left.node.start || 0) - (right.node.start || 0));
        return found;
      },

      /** Readable name of the field a parameter filters, taken from the
       *  expression around it: `edad >= {{ … }}` gives «edad», `IN {{ … }}`
       *  the column of the IN, `HAVING COUNT(*) >= {{ … }}` the aggregate.
       *  Empty when the parameter is not tied to a field. */
      headerOf(entry) {
        const node = entry.node;
        const parent = entry.parent;
        const nameOf = (expr) => {
          if (!expr || typeof expr !== "object") {
            return "";
          }
          if (expr.type === "column") {
            return expr.name ? String(expr.name) : "";
          }
          if (expr.type === "call") {
            return SqlPlanner.expressionLabel(expr);
          }
          return "";
        };
        if (!parent) {
          return "";
        }
        if (parent.type === "in") {
          return nameOf(parent.expr);
        }
        if (parent.type === "binary") {
          if (parent.op === "and" || parent.op === "or") {
            return "";
          }
          return nameOf(parent.left === node ? parent.right : parent.left);
        }
        if (parent.type === "between" && (parent.low === node || parent.high === node)) {
          return nameOf(parent.expr);
        }
        if (parent.type === "like" && parent.pattern === node) {
          return nameOf(parent.expr);
        }
        if (parent.type === "isnull") {
          return nameOf(parent.expr);
        }
        return "";
      },

      /** Binds the parameters of an AST: the chosen option (or the default)
       *  is written in the node, ready for the executor. `selections` is the
       *  list of chosen option indexes, in the order of the parameters. */
      bind(ast, project, state, selections, sql) {
        const ejecucion = SqlParams.stateOf(state);
        const entries = SqlParams.collect(ast);
        if (entries.length === 0) {
          return 0;
        }
        entries.forEach((entry, index) => {
          let options;
          try {
            options = SqlParams.optionsOf(entry.node.raw, project, ejecucion, entry.listContext);
          } catch (err) {
            SqlParams.position(err, entry.node, sql);
            throw err;
          }
          let selected = selections && Number.isInteger(selections[index])
            ? selections[index]
            : options.defaultIndex;
          if (selected < 0 || selected >= options.options.length) {
            selected = options.defaultIndex;
          }
          const values = options.options[selected].values;
          if (entry.listContext) {
            entry.node.values = values.slice();
          } else {
            entry.node.value = values.length > 0 ? values[0] : null;
          }
        });
        return entries.length;
      },

      /** Places of the {{ … }} of a SQL, read with the lexer of the engine
       *  (so the ones inside strings and comments do not count). A SQL that
       *  cannot be read has no parameters: they come back as an empty list. */
      paramSpans(sql) {
        try {
          return new SqlLexer(String(sql)).tokenize()
            .filter((token) => token.type === "param")
            .map((token) => ({ raw: token.raw, start: token.start, end: token.end }));
        } catch (err) {
          if (!(err instanceof SqlParseError)) {
            throw err;
          }
          return [];
        }
      },

      /** The text with the content of every {{ … }} rewritten by `rewrite`
       *  (the braces and the surrounding text are kept). With `script` the
       *  placeholders are scanned outside JavaScript strings and comments. */
      rewriteText(text, rewrite, script) {
        const source = String(text === undefined || text === null ? "" : text);
        const spans = script ? SqlParams.scanCode(source) : SqlParams.paramSpans(source);
        if (spans.length === 0) {
          return source;
        }
        let result = "";
        let cursor = 0;
        spans.forEach((span) => {
          const updated = rewrite(span.raw);
          const content = updated === undefined || updated === null ? span.raw : String(updated);
          result += source.slice(cursor, span.start);
          result += content === span.raw ? source.slice(span.start, span.end) : `{{${content}}}`;
          cursor = span.end;
        });
        return result + source.slice(cursor);
      },

      /** Analysis of the parameters of a SQL for the interface: every one
       *  with its label, its options and its default (or the reason why it
       *  cannot be offered). It runs the sources, never the query. */
      analyze(sql, project, state) {
        const ejecucion = SqlParams.stateOf(state);
        let ast;
        try {
          ast = new SqlParser(sql).parse();
        } catch (err) {
          if (PivotEngine.isPivot(sql)) {
            return PivotEngine.analyzeParams(sql, project, state);
          }
          return { ok: false, error: err, params: [] };
        }
        const params = SqlParams.collect(ast).map((entry) => {
          const info = SqlParams.describe(entry.node.raw);
          const base = {
            raw: entry.node.raw,
            source: info.source,
            label: info.label,
            start: entry.node.start,
            end: entry.node.end,
            line: entry.node.line,
            col: entry.node.col,
            listContext: entry.listContext,
            // The label of the parameter, when it has one, heads the
            // drop-down; otherwise the name of the field it filters.
            header: info.label || SqlParams.headerOf(entry),
          };
          try {
            const options = SqlParams.optionsOf(entry.node.raw, project, ejecucion, entry.listContext);
            return Object.assign(base, {
              kind: options.info.kind,
              options: options.options,
              defaultIndex: options.defaultIndex,
              error: "",
              hint: "",
            });
          } catch (err) {
            SqlParams.position(err, entry.node, sql);
            return Object.assign(base, {
              kind: "invalid",
              options: [],
              defaultIndex: 0,
              error: err.message,
              hint: err.hint || "",
            });
          }
        });
        return { ok: true, params: params, error: null };
      },

      /** Length of a JavaScript text literal, so the scanner can jump over
       *  it without reading placeholders inside it. */
      skipCodeString(code, start) {
        const quote = code[start];
        let index = start + 1;
        while (index < code.length) {
          if (code[index] === "\\") {
            index += 2;
            continue;
          }
          if (code[index] === quote) {
            return index + 1;
          }
          index += 1;
        }
        return code.length;
      },

      /** Placeholders of a JavaScript text: those outside its strings and
       *  comments, in code order. */
      scanCode(code) {
        const text = String(code === undefined || code === null ? "" : code);
        const spans = [];
        let index = 0;
        while (index < text.length) {
          const char = text[index];
          if (char === "'" || char === "\"" || char === "`") {
            index = SqlParams.skipCodeString(text, index);
            continue;
          }
          if (char === "/" && text[index + 1] === "/") {
            const end = text.indexOf("\n", index + 2);
            index = end < 0 ? text.length : end + 1;
            continue;
          }
          if (char === "/" && text[index + 1] === "*") {
            const end = text.indexOf("*/", index + 2);
            index = end < 0 ? text.length : end + 2;
            continue;
          }
          if (char === "{" && text[index + 1] === "{") {
            const end = text.indexOf("}}", index + 2);
            if (end < 0) {
              spans.push({
                raw: text.slice(index + 2).trim(),
                start: index,
                end: text.length,
                unterminated: true,
              });
              break;
            }
            spans.push({ raw: text.slice(index + 2, end).trim(), start: index, end: end + 2 });
            index = end + 2;
            continue;
          }
          index += 1;
        }
        return spans;
      },

      /** Analysis of the parameters of a script: every placeholder with its
       *  options and its default, or the reason why it cannot be offered. */
      analyzeCode(code, project, state) {
        const ejecucion = SqlParams.stateOf(state);
        const params = SqlParams.scanCode(code).map((span) => {
          const info = SqlParams.describe(span.raw);
          const base = {
            raw: span.raw,
            source: info.source,
            label: info.label,
            start: span.start,
            end: span.end,
            listContext: false,
            // A script has no fields: the label heads the drop-down and, with
            // no label, the interface numbers the parameter.
            header: info.label || "",
          };
          try {
            if (span.unterminated) {
              throw SqlParams.error("params.unterminated", { raw: span.raw });
            }
            const options = SqlParams.optionsOf(span.raw, project, ejecucion, false);
            return Object.assign(base, {
              kind: options.info.kind,
              options: options.options,
              defaultIndex: options.defaultIndex,
              error: "",
              hint: "",
            });
          } catch (err) {
            return Object.assign(base, {
              kind: "invalid",
              options: [],
              defaultIndex: 0,
              error: err.message,
              hint: err.hint || "",
            });
          }
        });
        return { ok: true, params: params };
      },

      /** SQL literal of a value of a parameter: numbers and booleans without
       *  quotes, text between single quotes (the ones inside, doubled). */
      sqlLiteral(value) {
        if (value === null || value === undefined) {
          return "NULL";
        }
        if (typeof value === "number") {
          return Number.isFinite(value) ? String(value) : "NULL";
        }
        if (typeof value === "boolean") {
          return value ? "TRUE" : "FALSE";
        }
        return `'${String(value).replace(/'/g, "''")}'`;
      },

      /** JavaScript literal of a value of a parameter. */
      jsLiteral(value) {
        if (value === null || value === undefined) {
          return "null";
        }
        if (typeof value === "number") {
          return Number.isFinite(value) ? String(value) : "null";
        }
        if (typeof value === "boolean") {
          return value ? "true" : "false";
        }
        if (typeof value === "string") {
          return JSON.stringify(value);
        }
        const json = JSON.stringify(value);
        return json === undefined ? "null" : json;
      },

      /** The JavaScript text with every placeholder replaced by the chosen
       *  value (the first option when there is none). */
      applyCode(code, analysis, selections) {
        let result = "";
        let cursor = 0;
        analysis.params.forEach((param, index) => {
          if (param.options.length === 0) {
            // Keep the reason the analysis found (a missing source, a circle…)
            // instead of a generic «no values».
            const error = new Error(param.error || I18n.t("params.noValues", { raw: param.raw }));
            error.hint = param.hint || "";
            throw error;
          }
          let selected = selections && Number.isInteger(selections[index])
            ? selections[index]
            : param.defaultIndex;
          if (selected < 0 || selected >= param.options.length) {
            selected = param.defaultIndex;
          }
          const option = param.options[selected] || param.options[param.defaultIndex] || param.options[0];
          const value = option.values.length > 0 ? option.values[0] : null;
          result += code.slice(cursor, param.start) + SqlParams.jsLiteral(value);
          cursor = param.end;
        });
        return result + code.slice(cursor);
      },
    };

