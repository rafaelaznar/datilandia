/* datilandia · engine · 14-format
       SQL AND JAVASCRIPT FORMATTERS
       The "Format" button of the query and script editors rewrites the code
       with one vertical structure: each clause or statement on its own line
       and its content indented. It only moves whitespace: the tokens (and
       therefore the result of the query or the script) do not change.
       ===================================================================== */
"use strict";

    const SqlFormatter = {
      /** Two spaces per level: the same indentation as the project's JSON. */
      STEP: 2,

      /** Words that cannot be identifiers unless they are bracketed. Only used
       *  to decide whether a parenthesis follows a keyword (a space) or a
       *  function name (no space). */
      KEYWORDS: new Set([
        "SELECT", "DISTINCT", "UNION", "INTERSECT", "EXCEPT", "FROM", "AS",
        "INNER", "LEFT", "RIGHT", "OUTER", "JOIN", "ON", "WHERE", "GROUP",
        "BY", "HAVING", "ORDER", "ASC", "DESC", "NULLS", "FIRST", "LAST",
        "LIMIT", "OFFSET", "AND", "OR", "NOT", "NULL", "TRUE", "FALSE",
        "IS", "IN", "BETWEEN", "LIKE", "ESCAPE", "EXISTS", "ANY", "SOME",
        "ALL", "CASE", "WHEN", "THEN", "ELSE", "END",
      ]),

      /** Splits the SQL into tokens, keeping the exact text of each one and
       *  the comments. It follows the lexical rules of src/datilandia/sql.ebnf:
       *  doubled quotes, bracket names, {{parameters}} and both comment forms. */
      tokenize(sql) {
        const text = String(sql == null ? "" : sql);
        const tokens = [];
        let pos = 0;
        const push = (type, value, raw, start) => {
          tokens.push({ type, value, raw, upper: value.toUpperCase(), start, end: pos });
        };
        while (pos < text.length) {
          const char = text[pos];
          if (char === " " || char === "\t" || char === "\r" || char === "\n") {
            pos += 1;
            continue;
          }
          if (char === "-" && text[pos + 1] === "-") {
            const start = pos;
            pos += 2;
            while (pos < text.length && text[pos] !== "\n") {
              pos += 1;
            }
            push("lineComment", text.slice(start, pos), text.slice(start, pos), start);
            continue;
          }
          if (char === "/" && text[pos + 1] === "*") {
            const start = pos;
            pos += 2;
            let closed = false;
            while (pos < text.length) {
              if (text[pos] === "*" && text[pos + 1] === "/") {
                pos += 2;
                closed = true;
                break;
              }
              pos += 1;
            }
            if (!closed) {
              throw new Error("the block comment is not closed (a «*/» is missing)");
            }
            push("blockComment", text.slice(start, pos), text.slice(start, pos), start);
            continue;
          }
          if (char === "'" || char === "\"") {
            const start = pos;
            const quote = char;
            pos += 1;
            let closed = false;
            while (pos < text.length) {
              if (text[pos] === quote) {
                if (text[pos + 1] === quote) {
                  pos += 2;
                  continue;
                }
                pos += 1;
                closed = true;
                break;
              }
              pos += 1;
            }
            if (!closed) {
              throw new Error("the text string is not closed");
            }
            push("string", text.slice(start + 1, pos - 1), text.slice(start, pos), start);
            continue;
          }
          if (char === "[") {
            const start = pos;
            pos += 1;
            while (pos < text.length && text[pos] !== "]") {
              pos += 1;
            }
            if (pos >= text.length) {
              throw new Error("the name between brackets is not closed");
            }
            pos += 1;
            push("bracket", text.slice(start + 1, pos - 1), text.slice(start, pos), start);
            continue;
          }
          if (char === "{" && text[pos + 1] === "{") {
            const start = pos;
            pos += 2;
            while (pos < text.length && !(text[pos] === "}" && text[pos + 1] === "}")) {
              pos += 1;
            }
            if (pos >= text.length) {
              throw new Error("the parameter {{ … }} is not closed");
            }
            pos += 2;
            push("param", text.slice(start + 2, pos - 2).trim(), text.slice(start, pos), start);
            continue;
          }
          if (/[0-9]/.test(char) || (char === "." && /[0-9]/.test(text[pos + 1] || ""))) {
            const start = pos;
            while (pos < text.length && /[0-9]/.test(text[pos])) {
              pos += 1;
            }
            if (text[pos] === ".") {
              pos += 1;
              while (pos < text.length && /[0-9]/.test(text[pos])) {
                pos += 1;
              }
            }
            push("number", text.slice(start, pos), text.slice(start, pos), start);
            continue;
          }
          if (/[\p{L}_]/u.test(char)) {
            const start = pos;
            pos += 1;
            while (pos < text.length && /[\p{L}\p{N}_]/u.test(text[pos])) {
              pos += 1;
            }
            push("word", text.slice(start, pos), text.slice(start, pos), start);
            continue;
          }
          const two = text.slice(pos, pos + 2);
          if (["<=", ">=", "<>", "!=", "==", "||"].includes(two)) {
            pos += 2;
            push("punct", two, two, pos - 2);
            continue;
          }
          if (",.()*+-/%<>=;".includes(char)) {
            pos += 1;
            push("punct", char, char, pos - 1);
            continue;
          }
          throw new Error(`the character «${char}» cannot be part of a query`);
        }
        return tokens;
      },

      /** Spaces that separate two tokens written on the same line. */
      spaceBetween(prev, current) {
        if (!prev) {
          return false;
        }
        const before = prev.value;
        const after = current.value;
        if (current.type === "punct") {
          if ([",", ".", ")", "]", ";", ":"].includes(after)) {
            return false;
          }
          if (after === "(") {
            if (before === "(") {
              return false;
            }
            return prev.type === "word" ? this.KEYWORDS.has(prev.upper) : true;
          }
          if (after === "*") {
            return !(before === "(" || before === ".");
          }
          return true;
        }
        if (prev.type === "punct") {
          if (["(", ".", "["].includes(before)) {
            return false;
          }
          if (before === "*") {
            return ![")", ",", ";"].includes(after);
          }
          if ((before === "-" || before === "+") && prev.unary) {
            return false;
          }
          return true;
        }
        return true;
      },

      /** Writes a token run as one or more plain lines (no indentation). Line
       *  comments close the line, so the code after them is never swallowed. */
      inlineLines(tokens) {
        const lines = [];
        let line = "";
        let prev = null;
        const append = (text, space) => {
          line = line === "" ? text : `${line}${space ? " " : ""}${text}`;
        };
        for (const token of tokens) {
          if (token.type === "lineComment") {
            append(token.raw, line !== "");
            lines.push(line);
            line = "";
            prev = null;
            continue;
          }
          if (token.type === "blockComment" && token.raw.includes("\n")) {
            if (line !== "") {
              lines.push(line);
              line = "";
            }
            token.raw.split("\n").forEach((part) => lines.push(part.trim()));
            prev = null;
            continue;
          }
          if (line === "") {
            line = token.raw;
          } else {
            append(token.raw, this.spaceBetween(prev, token));
          }
          if (token.type === "punct" && (token.value === "-" || token.value === "+")) {
            token.unary = !prev
              ? true
              : (prev.type === "punct"
                ? !([")", "]"].includes(prev.value))
                : (prev.type === "word" && this.KEYWORDS.has(prev.upper)));
          }
          prev = token;
        }
        if (line !== "") {
          lines.push(line);
        }
        return lines;
      },

      /** The same run in one line, when it is known to have no line comment. */
      inlineText(tokens) {
        return this.inlineLines(tokens).join(" ");
      },

      /** Is the first token of the run a statement that can be nested? */
      startsQuery(tokens) {
        for (const token of tokens) {
          if (token.type === "lineComment" || token.type === "blockComment") {
            continue;
          }
          return token.type === "word" && ["SELECT", "VALUES", "PIVOT"].includes(token.upper);
        }
        return false;
      },

      /** Index of the closing parenthesis of the one at `index`. */
      matchingParen(tokens, index) {
        let depth = 0;
        for (let i = index; i < tokens.length; i += 1) {
          const token = tokens[i];
          if (token.type === "punct" && token.value === "(") {
            depth += 1;
          } else if (token.type === "punct" && token.value === ")") {
            depth -= 1;
            if (depth === 0) {
              return i;
            }
          }
        }
        return -1;
      },

      /** Index of the END that closes the CASE at `index`. */
      matchingCaseEnd(tokens, index) {
        let depth = 0;
        for (let i = index; i < tokens.length; i += 1) {
          const token = tokens[i];
          if (token.type !== "word") {
            continue;
          }
          if (token.upper === "CASE") {
            depth += 1;
          } else if (token.upper === "END") {
            depth -= 1;
            if (depth === 0) {
              return i;
            }
          }
        }
        return -1;
      },

      /** Adds the indentation of `level` before every line. */
      padded(lines, level, step) {
        const pad = " ".repeat(level * (step || this.STEP));
        return lines.map((line) => (line === "" ? "" : pad + line));
      },

      /** The visible token after a run, skipping comments. */
      firstCodeToken(tokens) {
        return tokens.find((token) => token.type !== "lineComment" && token.type !== "blockComment") || null;
      },

      /** A leading comment block, separated from the statement. */
      leadingComments(tokens) {
        const comments = [];
        let index = 0;
        while (index < tokens.length && (tokens[index].type === "lineComment" || tokens[index].type === "blockComment")) {
          comments.push(tokens[index]);
          index += 1;
        }
        return { comments, rest: tokens.slice(index) };
      },

      /** Is this token the start of a clause of a SELECT? */
      clauseAt(tokens, index) {
        const token = tokens[index];
        if (token.type !== "word") {
          return null;
        }
        const upper = token.upper;
        if (["SELECT", "FROM", "WHERE", "HAVING", "LIMIT", "OFFSET"].includes(upper)) {
          return { name: upper, end: index + 1 };
        }
        if ((upper === "GROUP" || upper === "ORDER") && tokens[index + 1] && tokens[index + 1].type === "word"
          && tokens[index + 1].upper === "BY") {
          return { name: `${upper} BY`, end: index + 2 };
        }
        return null;
      },

      /** Clauses of a SELECT, at its own level (not inside subqueries or CASE). */
      clauses(tokens) {
        const found = [];
        let depth = 0;
        let cases = 0;
        for (let i = 0; i < tokens.length; i += 1) {
          const token = tokens[i];
          if (token.type === "punct" && token.value === "(") {
            depth += 1;
            continue;
          }
          if (token.type === "punct" && token.value === ")") {
            depth -= 1;
            continue;
          }
          if (depth !== 0 || token.type !== "word") {
            continue;
          }
          if (token.upper === "CASE") {
            cases += 1;
            continue;
          }
          if (token.upper === "END") {
            if (cases > 0) {
              cases -= 1;
            }
            continue;
          }
          if (cases !== 0) {
            continue;
          }
          const clause = this.clauseAt(tokens, i);
          if (clause) {
            found.push({ name: clause.name, start: i, content: clause.end });
            i = clause.end - 1;
          }
        }
        return found;
      },

      /** Split at top-level commas; the comma is dropped. */
      splitCommas(tokens) {
        const parts = [];
        let current = [];
        let depth = 0;
        let cases = 0;
        tokens.forEach((token) => {
          if (token.type === "punct" && token.value === "(") {
            depth += 1;
          } else if (token.type === "punct" && token.value === ")") {
            depth -= 1;
          } else if (token.type === "word" && token.upper === "CASE") {
            cases += 1;
          } else if (token.type === "word" && token.upper === "END" && cases > 0) {
            cases -= 1;
          }
          if (token.type === "punct" && token.value === "," && depth === 0 && cases === 0) {
            parts.push(current);
            current = [];
            return;
          }
          current.push(token);
        });
        if (current.length > 0 || parts.length > 0) {
          parts.push(current);
        }
        return parts;
      },

      /** Split a condition at its top-level AND and OR, keeping the operator
       *  of each part. The AND of BETWEEN and the AND/OR inside CASE are not
       *  separators. */
      splitBoolean(tokens) {
        const parts = [];
        let current = [];
        let operator = null;
        let depth = 0;
        let cases = 0;
        let between = 0;
        for (const token of tokens) {
          if (token.type === "punct" && token.value === "(") {
            depth += 1;
          } else if (token.type === "punct" && token.value === ")") {
            depth -= 1;
          } else if (token.type === "word" && token.upper === "CASE") {
            cases += 1;
          } else if (token.type === "word" && token.upper === "END" && cases > 0) {
            cases -= 1;
          }
          if (depth === 0 && cases === 0 && token.type === "word") {
            if (token.upper === "BETWEEN") {
              between += 1;
            } else if (token.upper === "AND" && between > 0) {
              between -= 1;
            } else if (token.upper === "AND" || token.upper === "OR") {
              parts.push({ operator, tokens: current });
              current = [];
              operator = token.raw;
              continue;
            }
          }
          current.push(token);
        }
        parts.push({ operator, tokens: current });
        return parts;
      },

      /** Lines of a SELECT (or of one of its blocks). */
      select(tokens, level) {
        const clauses = this.clauses(tokens);
        if (clauses.length === 0) {
          return this.expression(tokens, level);
        }
        const lines = [];
        clauses.forEach((clause, index) => {
          const headerEnd = clause.content;
          const next = clauses[index + 1];
          const contentEnd = next ? next.start : tokens.length;
          const header = this.inlineText(tokens.slice(clause.start, headerEnd));
          lines.push(...this.padded([header], level));
          const content = tokens.slice(headerEnd, contentEnd);
          lines.push(...this.clauseContent(clause.name, content, level + 1));
        });
        return lines;
      },

      /** Lines of the content of one clause. */
      clauseContent(name, tokens, level) {
        if (tokens.length === 0) {
          return [];
        }
        if (name === "SELECT") {
          this.trim(tokens);
          const items = this.splitCommas(tokens);
          return this.list(items, level);
        }
        if (name === "FROM") {
          return this.from(tokens, level);
        }
        if (name === "WHERE" || name === "HAVING") {
          return this.boolean(tokens, level);
        }
        if (name === "GROUP BY" || name === "ORDER BY") {
          return this.list(this.splitCommas(tokens), level);
        }
        return this.expression(tokens, level);
      },

      /** One expression per line, separated by commas. */
      list(parts, level) {
        const lines = [];
        parts.forEach((part, index) => {
          const item = this.expression(part, level);
          if (item.length === 0) {
            return;
          }
          if (index < parts.length - 1) {
            item[item.length - 1] += ",";
          }
          lines.push(...item);
        });
        return lines;
      },

      /** Removes the empty tokens at the ends (normally none). */
      trim(tokens) {
        while (tokens.length > 0 && tokens[0].type === "lineComment" && tokens[0].raw.trim() === "") {
          tokens.shift();
        }
        while (tokens.length > 0 && tokens[tokens.length - 1].type === "lineComment" && tokens[tokens.length - 1].raw.trim() === "") {
          tokens.pop();
        }
        return tokens;
      },

      /** Lines of a FROM: one source per line and one JOIN per line, with its
       *  ON condition indented under it. */
      from(tokens, level) {
        const joins = [];
        let depth = 0;
        let cases = 0;
        for (let i = 0; i < tokens.length; i += 1) {
          const token = tokens[i];
          if (token.type === "punct" && token.value === "(") {
            depth += 1;
            continue;
          }
          if (token.type === "punct" && token.value === ")") {
            depth -= 1;
            continue;
          }
          if (depth !== 0 || token.type !== "word") {
            continue;
          }
          if (token.upper === "CASE") {
            cases += 1;
            continue;
          }
          if (token.upper === "END" && cases > 0) {
            cases -= 1;
            continue;
          }
          if (cases !== 0 || token.upper !== "JOIN") {
            continue;
          }
          let start = i;
          if (i > 0 && tokens[i - 1].type === "word" && ["INNER", "LEFT", "RIGHT"].includes(tokens[i - 1].upper)) {
            start = i - 1;
          } else if (i > 1 && tokens[i - 1].type === "word" && tokens[i - 1].upper === "OUTER"
            && tokens[i - 2].type === "word" && ["LEFT", "RIGHT"].includes(tokens[i - 2].upper)) {
            start = i - 2;
          }
          joins.push(start);
        }
        const firstJoin = joins.length > 0 ? joins[0] : tokens.length;
        const lines = [];
        const sources = this.splitCommas(tokens.slice(0, firstJoin));
        sources.forEach((source, index) => {
          const item = this.expression(source, level);
          if (item.length === 0) {
            return;
          }
          if (index < sources.length - 1) {
            item[item.length - 1] += ",";
          }
          lines.push(...item);
        });
        joins.forEach((start, index) => {
          const end = index + 1 < joins.length ? joins[index + 1] : tokens.length;
          const joinTokens = tokens.slice(start, end);
          let on = -1;
          let d = 0;
          let c = 0;
          for (let i = 0; i < joinTokens.length; i += 1) {
            const token = joinTokens[i];
            if (token.type === "punct" && token.value === "(") {
              d += 1;
            } else if (token.type === "punct" && token.value === ")") {
              d -= 1;
            } else if (d === 0 && token.type === "word" && token.upper === "CASE") {
              c += 1;
            } else if (d === 0 && c > 0 && token.type === "word" && token.upper === "END") {
              c -= 1;
            } else if (d === 0 && c === 0 && token.type === "word" && token.upper === "ON") {
              on = i;
              break;
            }
          }
          const header = on >= 0 ? joinTokens.slice(0, on) : joinTokens;
          lines.push(...this.expression(header, level));
          if (on >= 0) {
            const condition = this.expression(joinTokens.slice(on + 1), level + 1);
            if (condition.length > 0) {
              const pad = " ".repeat((level + 1) * this.STEP);
              condition[0] = `${pad}ON ${condition[0].slice(pad.length)}`;
              lines.push(...condition);
            }
          }
        });
        return lines;
      },

      /** Lines of a WHERE or a HAVING: one condition per line. */
      boolean(tokens, level) {
        const parts = this.splitBoolean(tokens);
        const lines = [];
        parts.forEach((part) => {
          if (part.tokens.length === 0) {
            return;
          }
          const item = this.expression(part.tokens, level);
          if (item.length === 0) {
            return;
          }
          if (part.operator) {
            const pad = " ".repeat(level * this.STEP);
            item[0] = `${pad}${part.operator} ${item[0].slice(pad.length)}`;
          }
          lines.push(...item);
        });
        return lines;
      },

      /** Lines of an expression, expanding nested queries and CASE blocks. */
      expression(tokens, level) {
        tokens = tokens.slice();
        const lines = [];
        let buffer = [];
        let afterBlock = false;
        const pad = " ".repeat(level * this.STEP);
        const flush = () => {
          if (buffer.length === 0) {
            return;
          }
          const plain = this.inlineLines(buffer);
          if (afterBlock && lines.length > 0 && plain.length === 1) {
            const tail = plain[0];
            const glued = /^[)\]\[,;.(?:]/.test(tail);
            lines[lines.length - 1] += `${glued ? "" : " "}${tail}`;
          } else {
            plain.forEach((line) => lines.push(pad + line));
          }
          buffer = [];
          afterBlock = false;
        };
        let index = 0;
        while (index < tokens.length) {
          const token = tokens[index];
          if (token.type === "word" && token.upper === "CASE") {
            const end = this.matchingCaseEnd(tokens, index);
            if (end < 0) {
              buffer.push(token);
              index += 1;
              continue;
            }
            flush();
            const last = lines.length > 0 ? lines[lines.length - 1].trimEnd() : "";
            const caseLevel = /[([]$/.test(last) ? level + 1 : level;
            lines.push(...this.caseBlock(tokens.slice(index, end + 1), caseLevel));
            index = end + 1;
            afterBlock = true;
            continue;
          }
          if (token.type === "punct" && token.value === "(") {
            const close = this.matchingParen(tokens, index);
            if (close > index && this.startsQuery(tokens.slice(index + 1, close))) {
              flush();
              if (lines.length > 0 && !afterBlock) {
                lines[lines.length - 1] += " (";
              } else {
                lines.push(`${pad}(`);
              }
              lines.push(...this.query(tokens.slice(index + 1, close), level + 1));
              lines.push(`${pad})`);
              index = close + 1;
              afterBlock = true;
              continue;
            }
          }
          buffer.push(token);
          index += 1;
        }
        flush();
        return lines;
      },

      /** Lines of a CASE expression. */
      caseBlock(tokens, level) {
        const end = tokens.length - 1;
        const lines = [];
        let first = 1;
        let parens = 0;
        let nested = 0;
        for (let i = 1; i < end; i += 1) {
          const token = tokens[i];
          if (token.type === "punct" && token.value === "(") {
            parens += 1;
          } else if (token.type === "punct" && token.value === ")") {
            parens -= 1;
          } else if (parens === 0 && token.type === "word" && token.upper === "CASE") {
            nested += 1;
          } else if (parens === 0 && token.type === "word" && token.upper === "END") {
            if (nested > 0) {
              nested -= 1;
            }
          } else if (parens === 0 && nested === 0 && token.type === "word"
            && (token.upper === "WHEN" || token.upper === "ELSE")) {
            first = i;
            break;
          }
        }
        const header = this.inlineText(tokens.slice(0, first));
        lines.push(`${" ".repeat(level * this.STEP)}${header}`);
        let index = first;
        while (index < end) {
          const token = tokens[index];
          if (token.type !== "word" || (token.upper !== "WHEN" && token.upper !== "ELSE")) {
            break;
          }
          let next = index + 1;
          let branchParens = 0;
          let branchCases = 0;
          while (next < end) {
            const candidate = tokens[next];
            if (candidate.type === "punct" && candidate.value === "(") {
              branchParens += 1;
            } else if (candidate.type === "punct" && candidate.value === ")") {
              branchParens -= 1;
            } else if (branchParens === 0 && candidate.type === "word" && candidate.upper === "CASE") {
              branchCases += 1;
            } else if (branchParens === 0 && candidate.type === "word" && candidate.upper === "END") {
              if (branchCases > 0) {
                branchCases -= 1;
              }
            } else if (branchParens === 0 && branchCases === 0 && candidate.type === "word"
              && (candidate.upper === "WHEN" || candidate.upper === "ELSE")) {
              break;
            }
            next += 1;
          }
          const branch = tokens.slice(index, next);
          if (token.upper === "ELSE") {
            lines.push(...this.caseBranch(branch, level + 1, "ELSE"));
          } else {
            let then = -1;
            let thenParens = 0;
            let thenCases = 0;
            for (let i = 1; i < branch.length; i += 1) {
              const candidate = branch[i];
              if (candidate.type === "punct" && candidate.value === "(") {
                thenParens += 1;
              } else if (candidate.type === "punct" && candidate.value === ")") {
                thenParens -= 1;
              } else if (thenParens === 0 && candidate.type === "word" && candidate.upper === "CASE") {
                thenCases += 1;
              } else if (thenParens === 0 && candidate.type === "word" && candidate.upper === "END") {
                if (thenCases > 0) {
                  thenCases -= 1;
                }
              } else if (thenParens === 0 && thenCases === 0 && candidate.type === "word"
                && candidate.upper === "THEN") {
                then = i;
                break;
              }
            }
            if (then < 0) {
              lines.push(`${" ".repeat((level + 1) * this.STEP)}${this.inlineText(branch)}`);
            } else {
              const condition = this.inlineText(branch.slice(1, then));
              const result = this.expression(branch.slice(then + 1), level + 2);
              const head = `${" ".repeat((level + 1) * this.STEP)}WHEN ${condition} THEN`;
              if (result.length === 1) {
                const resultPad = " ".repeat((level + 2) * this.STEP);
                lines.push(`${head} ${result[0].slice(resultPad.length)}`);
              } else if (result.length > 1) {
                lines.push(head);
                lines.push(...result);
              } else {
                lines.push(head);
              }
            }
          }
          index = next;
        }
        lines.push(`${" ".repeat(level * this.STEP)}${this.inlineText(tokens.slice(end, end + 1))}`);
        if (tokens.length > end + 1) {
          const tail = this.inlineText(tokens.slice(end + 1));
          if (tail !== "") {
            lines[lines.length - 1] += ` ${tail}`;
          }
        }
        return lines;
      },

      /** One WHEN/ELSE branch of a CASE. */
      caseBranch(branch, level, keyword) {
        const lines = [];
        const text = this.inlineText(branch);
        lines.push(`${" ".repeat(level * this.STEP)}${text}`);
        return lines;
      },

      /** Lines of a PIVOT statement. */
      pivot(tokens, level) {
        const lines = [];
        const pad = " ".repeat(level * this.STEP);
        lines.push(`${pad}PIVOT`);
        const findWord = (from, wanted) => {
          let depth = 0;
          let cases = 0;
          for (let i = from; i < tokens.length; i += 1) {
            const token = tokens[i];
            if (token.type === "punct" && token.value === "(") {
              depth += 1;
            } else if (token.type === "punct" && token.value === ")") {
              depth -= 1;
            } else if (depth === 0 && token.type === "word" && token.upper === "CASE") {
              cases += 1;
            } else if (depth === 0 && token.type === "word" && token.upper === "END" && cases > 0) {
              cases -= 1;
            } else if (depth === 0 && cases === 0 && token.type === "word" && wanted.includes(token.upper)) {
              return i;
            }
          }
          return -1;
        };
        const findDefaultFill = (from) => {
          let depth = 0;
          for (let i = from; i < tokens.length - 1; i += 1) {
            const token = tokens[i];
            if (token.type === "punct" && token.value === "(") {
              depth += 1;
            } else if (token.type === "punct" && token.value === ")") {
              depth -= 1;
            } else if (depth === 0 && token.type === "word" && token.upper === "DEFAULT"
              && tokens[i + 1].type === "word" && tokens[i + 1].upper === "FILL") {
              return i;
            }
          }
          return -1;
        };
        const from = findWord(1, ["FROM"]);
        const afterFrom = from >= 0 ? findWord(from + 1, ["WHERE", "ROWS"]) : -1;
        const rows = findWord(afterFrom >= 0 ? afterFrom : 1, ["ROWS"]);
        const columns = rows >= 0 ? findWord(rows + 1, ["COLUMNS"]) : -1;
        const values = columns >= 0 ? findWord(columns + 1, ["VALUES"]) : -1;
        const totals = values >= 0 ? findWord(values + 1, ["TOTALS"]) : -1;
        const fill = values >= 0 ? findDefaultFill(values + 1) : -1;
        const add = (header, content, format) => {
          lines.push(...this.padded([header], level));
          lines.push(...format.call(this, content, level + 1));
        };
        if (from >= 0) {
          const end = afterFrom >= 0 ? afterFrom : tokens.length;
          add("FROM", tokens.slice(from + 1, end), this.from);
        }
        if (afterFrom >= 0 && tokens[afterFrom].upper === "WHERE") {
          const end = rows >= 0 ? rows : tokens.length;
          add("WHERE", tokens.slice(afterFrom + 1, end), this.boolean);
        }
        if (rows >= 0) {
          const end = columns >= 0 ? columns : (values >= 0 ? values : tokens.length);
          add("ROWS", tokens.slice(rows + 1, end), this.axis);
        }
        if (columns >= 0) {
          const end = values >= 0 ? values : tokens.length;
          add("COLUMNS", tokens.slice(columns + 1, end), this.axis);
        }
        if (values >= 0) {
          const end = totals >= 0 ? totals : (fill >= 0 ? fill : tokens.length);
          add("VALUES", tokens.slice(values + 1, end), this.values);
        }
        if (totals >= 0) {
          const end = fill >= 0 ? fill : tokens.length;
          add("TOTALS", tokens.slice(totals + 1, end), this.expression);
        }
        if (fill >= 0) {
          add("DEFAULT FILL", tokens.slice(fill + 2), this.expression);
        }
        return lines;
      },

      /** Lines of one axis of a PIVOT: dimensions, KEEP, ORDER BY and LIMIT. */
      axis(tokens, level) {
        const starts = [];
        let depth = 0;
        let cases = 0;
        for (let i = 0; i < tokens.length; i += 1) {
          const token = tokens[i];
          if (token.type === "punct" && token.value === "(") {
            depth += 1;
            continue;
          }
          if (token.type === "punct" && token.value === ")") {
            depth -= 1;
            continue;
          }
          if (depth !== 0 || token.type !== "word") {
            continue;
          }
          if (token.upper === "CASE") {
            cases += 1;
            continue;
          }
          if (token.upper === "END" && cases > 0) {
            cases -= 1;
            continue;
          }
          if (cases !== 0) {
            continue;
          }
          if (token.upper === "KEEP" || token.upper === "LIMIT") {
            starts.push({ name: token.upper, start: i, content: i + 1 });
          } else if (token.upper === "ORDER" && tokens[i + 1] && tokens[i + 1].type === "word"
            && tokens[i + 1].upper === "BY") {
            starts.push({ name: "ORDER BY", start: i, content: i + 2 });
          }
        }
        const first = starts.length > 0 ? starts[0].start : tokens.length;
        const lines = [];
        const dimensions = this.splitCommas(tokens.slice(0, first));
        dimensions.forEach((dimension, index) => {
          const item = this.expression(dimension, level);
          if (item.length === 0) {
            return;
          }
          if (index < dimensions.length - 1) {
            item[item.length - 1] += ",";
          }
          lines.push(...item);
        });
        starts.forEach((part, index) => {
          const end = index + 1 < starts.length ? starts[index + 1].start : tokens.length;
          const content = tokens.slice(part.content, end);
          lines.push(...this.padded([part.name], level));
          if (part.name === "ORDER BY") {
            lines.push(...this.list(this.splitCommas(content), level + 1));
          } else {
            lines.push(...this.expression(content, level + 1));
          }
        });
        return lines;
      },

      /** Lines of a VALUES statement or of the rows of a VALUES source. */
      values(tokens, level) {
        const first = this.firstCodeToken(tokens);
        const lines = [];
        if (first && first.type === "word" && first.upper === "VALUES") {
          const start = tokens.indexOf(first);
          lines.push(...this.padded([first.raw], level));
          lines.push(...this.list(this.splitCommas(tokens.slice(start + 1)), level + 1));
          return lines;
        }
        return this.list(this.splitCommas(tokens), level);
      },

      /** Formats a complete query (SQL or PIVOT). */
      query(tokens, level) {
        tokens = this.trim(tokens.slice());
        const leading = this.leadingComments(tokens);
        const lines = [];
        leading.comments.forEach((comment) => {
          if (comment.type === "blockComment" && comment.raw.includes("\n")) {
            comment.raw.split("\n").forEach((part) => lines.push(`${" ".repeat(level * this.STEP)}${part.trim()}`));
          } else {
            lines.push(`${" ".repeat(level * this.STEP)}${comment.raw.trim()}`);
          }
        });
        const rest = leading.rest;
        if (rest.length === 0) {
          return lines;
        }
        const first = this.firstCodeToken(rest);
        if (!first) {
          return lines;
        }
        if (first.type === "word" && first.upper === "PIVOT") {
          lines.push(...this.pivot(rest, level));
          return lines;
        }
        if (first.type === "word" && first.upper === "VALUES") {
          lines.push(...this.values(rest, level));
          return lines;
        }
        if (!(first.type === "word" && first.upper === "SELECT")) {
          return lines.concat(this.padded(this.inlineLines(rest), level));
        }
        const parts = [];
        let start = 0;
        let operator = null;
        let depth = 0;
        let cases = 0;
        for (let i = 0; i < rest.length; i += 1) {
          const token = rest[i];
          if (token.type === "punct" && token.value === "(") {
            depth += 1;
            continue;
          }
          if (token.type === "punct" && token.value === ")") {
            depth -= 1;
            continue;
          }
          if (depth !== 0 || token.type !== "word") {
            continue;
          }
          if (token.upper === "CASE") {
            cases += 1;
            continue;
          }
          if (token.upper === "END" && cases > 0) {
            cases -= 1;
            continue;
          }
          if (cases === 0 && ["UNION", "INTERSECT", "EXCEPT"].includes(token.upper)) {
            parts.push({ operator, tokens: rest.slice(start, i) });
            let end = i + 1;
            if (end < rest.length && rest[end].type === "word" && ["ALL", "DISTINCT"].includes(rest[end].upper)) {
              end += 1;
            }
            operator = this.inlineText(rest.slice(i, end));
            start = end;
            i = end - 1;
          }
        }
        parts.push({ operator, tokens: rest.slice(start) });
        parts.forEach((part, index) => {
          const body = part.tokens;
          if (index > 0) {
            lines.push("");
            lines.push(`${" ".repeat(level * this.STEP)}${part.operator}`);
            lines.push("");
          }
          if (body.length > 0) {
            lines.push(...this.queryBody(body, level));
          }
        });
        return lines;
      },

      /** Lines of a SELECT or VALUES body (without set operations). */
      queryBody(tokens, level) {
        const first = this.firstCodeToken(tokens);
        if (first && first.type === "word" && first.upper === "VALUES") {
          return this.values(tokens, level);
        }
        return this.select(tokens, level);
      },

      /** Public entry point. */
      format(sql) {
        const tokens = this.tokenize(sql);
        if (tokens.length === 0) {
          return "";
        }
        return this.query(tokens, 0).join("\n").replace(/\s+$/g, "");
      },
    };

    /* --------------------------------------------------------------------- */

    const JsFormatter = {
      /** Two spaces per block level. */
      STEP: 2,

      /** Words after which a line break would trigger automatic semicolon
       *  insertion; a newline written in the source is kept after them. */
      ASI_WORDS: new Set(["return", "throw", "break", "continue", "yield"]),

      /** Words that are followed by a parenthesised header with a space. */
      CONTROL_WORDS: new Set(["if", "for", "while", "switch", "catch", "with", "return", "throw"]),

      /** Words that can start a regular expression literal. */
      REGEX_WORDS: new Set([
        "return", "typeof", "instanceof", "in", "of", "new", "delete", "void",
        "throw", "case", "do", "else", "yield", "await",
      ]),

      /** Punctuators, longest first so that «===» wins over «==». */
      PUNCTUATORS: [
        ">>>=", "===", "!==", "**=", "<<=", ">>=", ">>>", "&&=", "||=", "??=",
        "...", "=>", "??", "?.", "**", "++", "--", "+=", "-=", "*=", "/=",
        "%=", "&=", "|=", "^=", "==", "!=", "<=", ">=", "&&", "||", "<<", ">>",
        "{", "}", "(", ")", "[", "]", ";", ",", ".", "<", ">", "+", "-", "*",
        "/", "%", "&", "|", "^", "!", "~", "?", ":", "=", "#", "@",
      ],

      /** Splits JavaScript into tokens, keeping comments, strings, template
       *  literals and regular expressions intact. */
      tokenize(code) {
        const text = String(code == null ? "" : code);
        const tokens = [];
        let pos = 0;
        let newline = false;
        let prev = null;
        const push = (type, raw, value) => {
          const token = {
            type,
            raw,
            value: value === undefined ? raw : value,
            newlineBefore: newline,
          };
          tokens.push(token);
          if (type !== "comment") {
            prev = token;
            newline = false;
          }
          return token;
        };
        const skipString = (quote) => {
          const start = pos;
          pos += 1;
          while (pos < text.length) {
            if (text[pos] === "\\") {
              pos += 2;
              continue;
            }
            if (text[pos] === quote) {
              pos += 1;
              return text.slice(start, pos);
            }
            if (quote !== "`" && text[pos] === "\n") {
              throw new Error("the text string is not closed");
            }
            pos += 1;
          }
          throw new Error("the text string is not closed");
        };
        const skipTemplateExpression = () => {
          let depth = 1;
          while (pos < text.length && depth > 0) {
            const char = text[pos];
            if (char === "'" || char === "\"") {
              skipString(char);
            } else if (char === "`") {
              skipTemplate();
            } else if (char === "/" && text[pos + 1] === "/") {
              while (pos < text.length && text[pos] !== "\n") {
                pos += 1;
              }
            } else if (char === "/" && text[pos + 1] === "*") {
              pos += 2;
              while (pos < text.length && !(text[pos] === "*" && text[pos + 1] === "/")) {
                pos += 1;
              }
              pos += 2;
            } else if (char === "{") {
              depth += 1;
              pos += 1;
            } else if (char === "}") {
              depth -= 1;
              pos += 1;
            } else {
              pos += 1;
            }
          }
        };
        const skipTemplate = () => {
          const start = pos;
          pos += 1;
          while (pos < text.length) {
            const char = text[pos];
            if (char === "\\") {
              pos += 2;
              continue;
            }
            if (char === "`") {
              pos += 1;
              return text.slice(start, pos);
            }
            if (char === "$" && text[pos + 1] === "{") {
              pos += 2;
              skipTemplateExpression();
              continue;
            }
            pos += 1;
          }
          throw new Error("the template text is not closed");
        };
        const regexAllowed = () => {
          if (!prev) {
            return true;
          }
          if (prev.type === "punct") {
            return ![")", "]", "}", "++", "--"].includes(prev.value);
          }
          if (prev.type === "word") {
            return this.REGEX_WORDS.has(prev.value);
          }
          return false;
        };
        const readRegex = () => {
          const start = pos;
          pos += 1;
          let inClass = false;
          while (pos < text.length) {
            const char = text[pos];
            if (char === "\\") {
              pos += 2;
              continue;
            }
            if (char === "\n") {
              pos = start;
              return null;
            }
            if (char === "[") {
              inClass = true;
              pos += 1;
              continue;
            }
            if (char === "]") {
              inClass = false;
              pos += 1;
              continue;
            }
            if (char === "/" && !inClass) {
              pos += 1;
              while (pos < text.length && /[a-z]/i.test(text[pos])) {
                pos += 1;
              }
              return text.slice(start, pos);
            }
            pos += 1;
          }
          pos = start;
          return null;
        };
        const readNumber = () => {
          const start = pos;
          if (text[pos] === "0" && /[xXbBoO]/.test(text[pos + 1] || "")) {
            pos += 2;
            while (pos < text.length && /[0-9a-fA-F_]/.test(text[pos])) {
              pos += 1;
            }
          } else {
            while (pos < text.length && /[0-9_]/.test(text[pos])) {
              pos += 1;
            }
            if (text[pos] === ".") {
              pos += 1;
              while (pos < text.length && /[0-9_]/.test(text[pos])) {
                pos += 1;
              }
            }
            if (/[eE]/.test(text[pos] || "")) {
              const exponent = pos;
              pos += 1;
              if (text[pos] === "+" || text[pos] === "-") {
                pos += 1;
              }
              if (!/[0-9]/.test(text[pos] || "")) {
                pos = exponent;
              } else {
                while (pos < text.length && /[0-9_]/.test(text[pos])) {
                  pos += 1;
                }
              }
            }
          }
          if (text[pos] === "n") {
            pos += 1;
          }
          return text.slice(start, pos);
        };
        while (pos < text.length) {
          const char = text[pos];
          if (char === " " || char === "\t" || char === "\r" || char === "\n") {
            if (char === "\n" || char === "\r") {
              newline = true;
            }
            pos += 1;
            continue;
          }
          if (char === "/" && text[pos + 1] === "/") {
            const start = pos;
            pos += 2;
            while (pos < text.length && text[pos] !== "\n") {
              pos += 1;
            }
            push("comment", text.slice(start, pos), "line");
            newline = true;
            continue;
          }
          if (char === "/" && text[pos + 1] === "*") {
            const start = pos;
            pos += 2;
            let closed = false;
            while (pos < text.length) {
              if (text[pos] === "*" && text[pos + 1] === "/") {
                pos += 2;
                closed = true;
                break;
              }
              pos += 1;
            }
            if (!closed) {
              throw new Error("the block comment is not closed");
            }
            const raw = text.slice(start, pos);
            push("comment", raw, raw.includes("\n") ? "block-multiline" : "block");
            if (raw.includes("\n")) {
              newline = true;
            }
            continue;
          }
          if (char === "{" && text[pos + 1] === "{") {
            const start = pos;
            pos += 2;
            while (pos < text.length && !(text[pos] === "}" && text[pos + 1] === "}")) {
              pos += 1;
            }
            if (pos >= text.length) {
              throw new Error("the parameter {{ … }} is not closed");
            }
            pos += 2;
            push("param", text.slice(start, pos));
            continue;
          }
          if (char === "'" || char === "\"") {
            const raw = skipString(char);
            push("string", raw);
            continue;
          }
          if (char === "`") {
            const raw = skipTemplate();
            push("template", raw);
            continue;
          }
          if (char === "/" && regexAllowed()) {
            const raw = readRegex();
            if (raw !== null) {
              push("regex", raw);
              continue;
            }
          }
          if (/[\p{L}_$]/u.test(char)) {
            const start = pos;
            pos += 1;
            while (pos < text.length && /[\p{L}\p{N}_$]/u.test(text[pos])) {
              pos += 1;
            }
            push("word", text.slice(start, pos));
            continue;
          }
          if (/[0-9]/.test(char) || (char === "." && /[0-9]/.test(text[pos + 1] || ""))) {
            const raw = readNumber();
            push("number", raw);
            continue;
          }
          let punct = null;
          for (const candidate of this.PUNCTUATORS) {
            if (text.startsWith(candidate, pos)) {
              punct = candidate;
              break;
            }
          }
          if (!punct) {
            throw new Error(`the character «${char}» cannot be part of a script`);
          }
          pos += punct.length;
          push("punct", punct);
        }
        return tokens;
      },

      /** Previous token that is not a comment. */
      previousCode(tokens, index) {
        for (let i = index - 1; i >= 0; i -= 1) {
          if (tokens[i].type !== "comment") {
            return tokens[i];
          }
        }
        return null;
      },

      /** Index of the closing bracket that matches the one at `index`. */
      matching(tokens, index) {
        const open = tokens[index].value;
        const close = open === "(" ? ")" : (open === "[" ? "]" : "}");
        let depth = 0;
        for (let i = index; i < tokens.length; i += 1) {
          if (tokens[i].type !== "punct") {
            continue;
          }
          if (tokens[i].value === open) {
            depth += 1;
          } else if (tokens[i].value === close) {
            depth -= 1;
            if (depth === 0) {
              return i;
            }
          }
        }
        return -1;
      },

      /** Is the parenthesis at `index` a function parameter list? */
      isParameterList(tokens, index) {
        if (tokens[index].value !== "(") {
          return false;
        }
        const close = this.matching(tokens, index);
        if (close < 0) {
          return false;
        }
        let after = close + 1;
        while (after < tokens.length && tokens[after].type === "comment") {
          after += 1;
        }
        if (after >= tokens.length) {
          return false;
        }
        const token = tokens[after];
        return (token.type === "punct" && token.value === "=>")
          || (token.type === "punct" && token.value === "{");
      },

      /** Is there a next token (skipping comments) with that value? */
      nextCode(tokens, index) {
        for (let i = index + 1; i < tokens.length; i += 1) {
          if (tokens[i].type !== "comment") {
            return tokens[i];
          }
        }
        return null;
      },

      /** Is the brace at `index` a destructuring pattern instead of an object
       *  literal or a block? */
      isPatternBrace(tokens, index, contexts) {
        const prev = this.previousCode(tokens, index);
        const top = contexts[contexts.length - 1];
        if (prev && prev.type === "word" && ["const", "let", "var"].includes(prev.value)) {
          return true;
        }
        if (top && top.kind === "pattern") {
          return true;
        }
        const close = this.matching(tokens, index);
        if (close < 0) {
          return false;
        }
        const after = this.nextCode(tokens, close);
        if (after && after.type === "punct" && after.value === "=") {
          return true;
        }
        if (after && after.type === "punct" && (after.value === ")" || after.value === ",")) {
          let depth = contexts.length - 1;
          while (depth >= 0 && contexts[depth].kind !== "params") {
            depth -= 1;
          }
          if (depth >= 0) {
            return true;
          }
        }
        return false;
      },

      /** Is the bracket at `index` a destructuring pattern? */
      isPatternBracket(tokens, index, contexts) {
        const prev = this.previousCode(tokens, index);
        const top = contexts[contexts.length - 1];
        if (prev && prev.type === "word" && ["const", "let", "var"].includes(prev.value)) {
          return true;
        }
        if (top && top.kind === "pattern") {
          return true;
        }
        const close = this.matching(tokens, index);
        if (close < 0) {
          return false;
        }
        const after = this.nextCode(tokens, close);
        if (after && after.type === "punct" && after.value === "=") {
          return true;
        }
        if (after && after.type === "punct" && (after.value === ")" || after.value === ",")) {
          let depth = contexts.length - 1;
          while (depth >= 0 && contexts[depth].kind !== "params") {
            depth -= 1;
          }
          if (depth >= 0) {
            return true;
          }
        }
        return false;
      },

      /** Is the brace a block (function, if, class…) and not an object? */
      isBlockBrace(tokens, index) {
        const prev = this.previousCode(tokens, index);
        if (!prev) {
          return true;
        }
        if (prev.type === "punct" && prev.value === "=>") {
          return true;
        }
        if (prev.type === "punct" && prev.value === ")") {
          return true;
        }
        if (prev.type === "word") {
          if (["else", "try", "finally", "do"].includes(prev.value)) {
            return true;
          }
          const before = this.previousCode(tokens, tokens.indexOf(prev));
          if (before && before.type === "word" && (before.value === "class" || before.value === "function")) {
            return true;
          }
        }
        if (prev.type === "punct" && [";", "{", "}"].includes(prev.value)) {
          return true;
        }
        return false;
      },

      /** Kind of the opening brace at `index`. */
      braceKind(tokens, index, contexts) {
        if (this.isPatternBrace(tokens, index, contexts)) {
          return "pattern";
        }
        if (this.isBlockBrace(tokens, index)) {
          return "block";
        }
        return "object";
      },

      /** Kind of the opening bracket at `index`. */
      bracketKind(tokens, index, contexts) {
        if (this.isPatternBracket(tokens, index, contexts)) {
          return "pattern";
        }
        const prev = this.previousCode(tokens, index);
        if (prev && (prev.type === "word" && !["return", "case", "delete", "typeof", "void", "yield", "await", "in", "of", "instanceof", "const", "let", "var", "new"].includes(prev.value)
          || prev.type === "number" || prev.type === "string" || prev.type === "template"
          || (prev.type === "punct" && [")", "]", "}"].includes(prev.value)))) {
          return "index";
        }
        return "array";
      },

      /** Number of method calls linked by dots from the dot at `index`:
       *  `datos.filter(...).map(...)` has two and `console.log(i)` one. */
      chainCalls(tokens, index) {
        let count = 0;
        let i = index;
        while (i < tokens.length && tokens[i].type === "punct" && tokens[i].value === ".") {
          let name = i + 1;
          while (name < tokens.length && tokens[name].type === "comment") {
            name += 1;
          }
          if (name >= tokens.length || tokens[name].type !== "word") {
            break;
          }
          let open = name + 1;
          while (open < tokens.length && tokens[open].type === "comment") {
            open += 1;
          }
          if (open >= tokens.length || tokens[open].type !== "punct" || tokens[open].value !== "(") {
            break;
          }
          count += 1;
          const close = this.matching(tokens, open);
          if (close < 0) {
            break;
          }
          i = close + 1;
          while (i < tokens.length && tokens[i].type === "comment") {
            i += 1;
          }
        }
        return count;
      },

      /** Is a space needed between two tokens on the same line? */
      spaceBetween(prev, token, contexts) {
        if (!prev) {
          return false;
        }
        const value = token.value;
        const before = prev.value;
        if (token.type === "punct") {
          if ([",", ";", ")", "]", "}", ".", "?."].includes(value)) {
            return false;
          }
          if (value === ":") {
            return false;
          }
          if (value === "(") {
            if (prev.type === "word") {
              return this.CONTROL_WORDS.has(prev.value) || prev.value === "function";
            }
            if (prev.type === "punct" && ["(", "[", "{"].includes(before)) {
              return false;
            }
            if (prev.type === "punct" && [")", "]"].includes(before)) {
              return false;
            }
            return true;
          }
          if (value === "[") {
            if (prev.type === "word" && !["return", "case", "delete", "typeof", "void", "yield", "await", "in", "of", "instanceof", "const", "let", "var", "new"].includes(prev.value)) {
              return false;
            }
            if (prev.type === "punct" && [")", "]", "?.", "."].includes(before)) {
              return false;
            }
            return true;
          }
          if (value === "{") {
            return !["(", "[", "{"].includes(before);
          }
          if (value === "++" || value === "--" || value === "#" || value === "@") {
            return false;
          }
          if (value === "!" || value === "~" || value === "...") {
            return !(prev.type === "punct" && ![")", "]", "?", ":", ",", ";"].includes(before));
          }
          if ((value === "+" || value === "-") && token.unary) {
            return false;
          }
          return true;
        }
        if (prev.type === "punct") {
          if (["(", "[", ".", "?.", "!", "~", "...", "#", "@"].includes(before)) {
            return false;
          }
          if ((before === "+" || before === "-") && prev.unary) {
            return false;
          }
          if (before === "++" || before === "--") {
            return !prev.postfix;
          }
          return true;
        }
        return true;
      },

      /** Writes the comment token, with its own line when it has newlines. */
      writeComment(writer, token) {
        if (token.value === "line") {
          if (writer.line.trim() !== "") {
            writer.space();
          }
          writer.append(token.raw);
          writer.newline();
          return;
        }
        if (token.value === "block-multiline") {
          writer.newline();
          token.raw.split("\n").forEach((part, index) => {
            if (index > 0) {
              writer.newline();
            }
            writer.append(part.trim());
          });
          writer.newline();
          return;
        }
        if (writer.line.trim() !== "") {
          writer.space();
        }
        writer.append(token.raw);
        writer.space();
      },

      /** Formats the JavaScript code of a script. */
      format(code) {
        const tokens = this.tokenize(code);
        if (tokens.length === 0) {
          return "";
        }
        const writer = {
          lines: [],
          line: "",
          indent: 0,
          stack: [],
          lineIndent: 0,
          ensure() {
            if (this.line === "") {
              this.line = " ".repeat(this.lineIndent * JsFormatter.STEP);
            }
          },
          append(text) {
            this.ensure();
            this.line += text;
          },
          space() {
            if (this.line !== "" && !this.line.endsWith(" ")) {
              this.line += " ";
            }
          },
          newline() {
            if (this.line.trim() !== "") {
              this.lines.push(this.line.replace(/\s+$/g, ""));
            }
            this.line = "";
            this.lineIndent = this.indent;
          },
          open() {
            this.stack.push({ indent: this.indent, lineIndent: this.lineIndent });
            this.indent = this.lineIndent + 1;
          },
          close() {
            const saved = this.stack.length > 0
              ? this.stack.pop()
              : { indent: Math.max(0, this.indent - 1), lineIndent: Math.max(0, this.indent - 1) };
            this.indent = saved.indent;
            return saved.lineIndent;
          },
          result() {
            this.newline();
            while (this.lines.length > 0 && this.lines[this.lines.length - 1] === "") {
              this.lines.pop();
            }
            return this.lines.join("\n");
          },
        };
        const root = { kind: "root", multiline: false, ternary: 0 };
        const contexts = [];
        let prev = null;
        let caseLine = false;
        let caseBody = false;
        const writeWord = (token) => {
          const literal = contexts.length > 0
            && ["object", "pattern", "array"].includes(contexts[contexts.length - 1].kind);
          if ((token.value === "case" || token.value === "default") && !literal) {
            if (caseBody) {
              writer.indent = Math.max(0, writer.indent - 1);
              caseBody = false;
            }
            writer.newline();
            writer.lineIndent = writer.indent;
          }
          if (writer.line === "") {
            writer.lineIndent = writer.indent;
          }
          if (writer.line.trim() !== "" && this.spaceBetween(prev, token, contexts)) {
            writer.space();
          }
          writer.append(token.raw);
          if (token.value === "case" || token.value === "default") {
            caseLine = true;
          }
        };
        const top = () => contexts[contexts.length - 1] || root;
        const insideFor = () => contexts.some((context) => context.kind === "for");
        for (let index = 0; index < tokens.length; index += 1) {
          const token = tokens[index];
          if (token.type === "comment") {
            this.writeComment(writer, token);
            continue;
          }
          if (token.newlineBefore && prev) {
            const ascii = prev.type === "word" && this.ASI_WORDS.has(prev.value)
              && !(token.type === "punct" && [";", ",", ")", "]", "}"].includes(token.value));
            const increment = token.type === "punct" && (token.value === "++" || token.value === "--")
              && (prev.type === "word" || prev.type === "number" || prev.type === "string"
                || prev.type === "template" || prev.type === "regex"
                || (prev.type === "punct" && [")", "]"].includes(prev.value)));
            if (ascii || increment) {
              writer.newline();
            }
          }
          if (token.type === "word") {
            writeWord(token);
          } else if (token.type === "punct") {
            if (token.value === "(" || token.value === "[" || token.value === "{") {
              if (token.value === "{") {
                const next = this.nextCode(tokens, index);
                const empty = next && next.type === "punct" && next.value === "}";
                const kind = empty ? "block" : this.braceKind(tokens, index, contexts);
                const multiline = !empty && kind !== "pattern";
                if (writer.line.trim() !== "" && this.spaceBetween(prev, token, contexts)) {
                  writer.space();
                }
                writer.append("{");
                contexts.push({ kind, multiline, empty, ternary: 0 });
                if (multiline) {
                  writer.open();
                  writer.newline();
                }
              } else if (token.value === "[") {
                const kind = this.bracketKind(tokens, index, contexts);
                const next = this.nextCode(tokens, index);
                const empty = next && next.type === "punct" && next.value === "]";
                const multiline = !empty && kind === "array";
                if (writer.line.trim() !== "" && this.spaceBetween(prev, token, contexts)) {
                  writer.space();
                }
                writer.append("[");
                contexts.push({ kind, multiline, empty, ternary: 0 });
                if (multiline) {
                  writer.open();
                  writer.newline();
                }
              } else {
                const kind = prev && prev.type === "word" && prev.value === "for"
                  ? "for"
                  : (this.isParameterList(tokens, index) ? "params" : "paren");
                if (writer.line.trim() !== "" && this.spaceBetween(prev, token, contexts)) {
                  writer.space();
                }
                writer.append("(");
                contexts.push({ kind, multiline: false, ternary: 0 });
              }
            } else if (token.value === ")" || token.value === "]" || token.value === "}") {
              const context = contexts.pop() || { kind: "paren", multiline: false };
              if (token.value === "}") {
                if (context.multiline) {
                  writer.newline();
                  writer.lineIndent = writer.close();
                  writer.append("}");
                } else {
                  if (context.kind === "pattern" && writer.line.trim() !== "" && !writer.line.trimEnd().endsWith("{")) {
                    writer.space();
                  }
                  writer.append("}");
                }
              } else if (token.value === "]" && context.multiline) {
                writer.newline();
                writer.lineIndent = writer.close();
                writer.append("]");
              } else {
                writer.append(token.raw);
              }
              const next = this.nextCode(tokens, index);
              if (token.value === "}") {
                const glue = next && next.type === "punct"
                  && [";", ",", ")", "]", ".", "?.", "(", ":", "?", "=>", "+", "-", "*", "/", "%", "&&", "||", "??", "=", "==", "===", "!=", "!==", "<", ">", "<=", ">="].includes(next.value);
                const join = next && next.type === "word" && ["else", "catch", "finally", "while"].includes(next.value);
                if (!glue && !join && context.multiline) {
                  writer.newline();
                }
                caseLine = false;
                caseBody = false;
              }
              if (token.value === ")" && context.kind === "for") {
                // The semicolons inside the header were written with spaces.
              }
            } else if (token.value === ";") {
              if (writer.line.trim() !== "" && !insideFor()) {
                writer.append(";");
                writer.newline();
              } else {
                writer.append(";");
                writer.space();
              }
              caseLine = false;
              root.ternary = 0;
              top().ternary = 0;
            } else if (token.value === ",") {
              writer.append(",");
              const container = top();
              if (container && container.multiline && ["object", "array", "block"].includes(container.kind)) {
                writer.newline();
              } else {
                writer.space();
              }
            } else if (token.value === ":") {
              const context = top();
              if (context.ternary > 0) {
                writer.space();
                writer.append(":");
                writer.space();
                context.ternary -= 1;
              } else {
                writer.append(":");
                if (caseLine && !["object", "pattern", "array"].includes(context.kind)) {
                  writer.indent += 1;
                  caseBody = true;
                  writer.newline();
                  caseLine = false;
                } else {
                  writer.space();
                }
              }
            } else if (token.value === "." || token.value === "?.") {
              const next = this.nextCode(tokens, index);
              const afterNext = next ? this.nextCode(tokens, tokens.indexOf(next)) : null;
              const method = next && next.type === "word" && afterNext
                && afterNext.type === "punct" && afterNext.value === "(";
              const calls = this.chainCalls(tokens, index);
              const chain = method && prev && (
                (prev.type === "punct" && prev.value === ")")
                || (prev.type === "punct" && prev.value === "]" && calls >= 2)
                || (prev.type === "word" && !/^[A-Z]/.test(prev.value) && calls >= 2)
              );
              if (token.value === "." && chain && writer.line.trim() !== "") {
                writer.newline();
                writer.lineIndent = writer.indent + 1;
              }
              writer.append(token.value);
            } else if (token.value === "=>") {
              if (this.spaceBetween(prev, token, contexts)) {
                writer.space();
              }
              writer.append("=>");
              writer.space();
            } else if (token.value === "++" || token.value === "--") {
              const postfix = prev && (prev.type === "word" || prev.type === "number"
                || prev.type === "string" || prev.type === "template"
                || (prev.type === "punct" && [")", "]"].includes(prev.value)));
              token.postfix = Boolean(postfix);
              if (!postfix && this.spaceBetween(prev, token, contexts)) {
                writer.space();
              }
              writer.append(token.value);
              if (postfix) {
                // No space after a postfix operator.
              }
            } else if (token.value === "+" || token.value === "-") {
              token.unary = !prev
                || (prev.type === "punct" && ![")", "]", "}"].includes(prev.value))
                || (prev.type === "word" && this.REGEX_WORDS.has(prev.value));
              if (this.spaceBetween(prev, token, contexts)) {
                writer.space();
              }
              writer.append(token.value);
            } else {
              if (token.value === "?") {
                top().ternary += 1;
              }
              if (this.spaceBetween(prev, token, contexts)) {
                writer.space();
              }
              writer.append(token.value);
            }
          } else {
            if (this.spaceBetween(prev, token, contexts)) {
              writer.space();
            }
            writer.append(token.raw);
          }
          prev = token;
        }
        return writer.result();
      },
    };
