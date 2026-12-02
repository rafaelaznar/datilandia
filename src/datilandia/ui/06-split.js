/* datilandia · ui · 06-split (index.html 22936-23109) */
"use strict";

    /* =====================================================================
       6d-bis · THE EDITING AREA: VERTICAL OR HORIZONTAL
       The query editor and the script editor can put their text box above
       the result (vertical, as always) or to the left of it (horizontal),
       with a handle between both panes to change the width. Every editor
       keeps its own arrangement.
       ===================================================================== */

    const UiSplit = {
      /** Narrowest editor, arrow step and starting width, in pixels. */
      MIN: 220,
      DEFAULT: 480,
      STEP: 24,
      /** Least room left to the result when the editor grows. */
      RESULT_MIN: 260,

      /** Elements and state of each editor. */
      VIEWS: {
        query: {
          button: "btn-query-split",
          split: "query-split",
          handle: "query-splitter",
        },
        script: {
          button: "btn-script-split",
          split: "script-split",
          handle: "script-splitter",
        },
      },

      /** Arrangement («vertical»: above; «horizontal»: to the left) and width
       *  of each editor. */
      state: {
        query: { mode: "vertical", width: 480 },
        script: { mode: "vertical", width: 480 },
      },

      /** Drag in progress: { view, originX, originWidth }. */
      dragging: null,

      /** Whether the listener that re-clamps the width on resize is wired. */
      resizeWired: false,

      /** Wires the buttons and the handles of both editors. */
      bind() {
        Object.keys(UiSplit.VIEWS).forEach((view) => {
          const elements = UiSplit.VIEWS[view];
          document.getElementById(elements.button).addEventListener("click", () => UiSplit.toggle(view));
          const handle = document.getElementById(elements.handle);
          handle.addEventListener("pointerdown", (event) => UiSplit.start(view, event));
          handle.addEventListener("pointermove", (event) => UiSplit.move(event));
          handle.addEventListener("pointerup", (event) => UiSplit.stop(event));
          handle.addEventListener("pointercancel", (event) => UiSplit.stop(event));
          handle.addEventListener("dblclick", () => UiSplit.setWidth(view, UiSplit.DEFAULT));
          handle.addEventListener("keydown", (event) => UiSplit.onKeydown(view, event));
          UiSplit.apply(view);
        });
        if (!UiSplit.resizeWired) {
          UiSplit.resizeWired = true;
          window.addEventListener("resize", () => Object.keys(UiSplit.VIEWS).forEach((view) => UiSplit.fit(view)));
        }
      },

      /** Passes one editor to the other arrangement. */
      toggle(view) {
        const state = UiSplit.state[view];
        state.mode = state.mode === "horizontal" ? "vertical" : "horizontal";
        UiSplit.apply(view);
        setStatus(I18n.t(state.mode === "horizontal" ? "split.modeHorizontal" : "split.modeVertical"));
      },

      /** Widest editor of a view: the room the split leaves once the result
       *  keeps its minimum. While the view is hidden it is not measured, so
       *  the chosen width is respected. */
      maxWidth(view) {
        const split = document.getElementById(UiSplit.VIEWS[view].split);
        const available = split ? split.clientWidth : 0;
        if (available <= 0) {
          return Math.max(UiSplit.DEFAULT, UiSplit.state[view].width);
        }
        return Math.max(UiSplit.MIN, Math.floor(available - UiSplit.RESULT_MIN));
      },

      /** Paints the arrangement, the label and the width of one editor. */
      apply(view) {
        const state = UiSplit.state[view];
        const elements = UiSplit.VIEWS[view];
        const horizontal = state.mode === "horizontal";
        document.getElementById(elements.split).dataset.split = state.mode;
        const button = document.getElementById(elements.button);
        button.setAttribute("aria-pressed", String(horizontal));
        const label = document.getElementById(`${elements.button}-label`);
        label.dataset.i18n = horizontal ? "split.editorLeft" : "split.editorAbove";
        label.textContent = I18n.t(label.dataset.i18n);
        UiSplit.setWidth(view, state.width);
      },

      /** Applies a width, clamped between the minimum and the maximum of the
       *  view; the chosen width is remembered even in vertical mode. */
      setWidth(view, pixels) {
        const state = UiSplit.state[view];
        const elements = UiSplit.VIEWS[view];
        const width = Math.min(Math.max(Math.round(pixels), UiSplit.MIN), UiSplit.maxWidth(view));
        state.width = width;
        document.getElementById(elements.split).style.setProperty("--split-editor", `${width}px`);
        const handle = document.getElementById(elements.handle);
        handle.setAttribute("aria-valuenow", String(width));
        handle.setAttribute("aria-valuemin", String(UiSplit.MIN));
        handle.setAttribute("aria-valuemax", String(UiSplit.maxWidth(view)));
        return width;
      },

      /** After a resize of the window the editor may no longer fit: it is
       *  narrowed to the new maximum. */
      fit(view) {
        UiSplit.setWidth(view, UiSplit.state[view].width);
      },

      /** Starts a drag on the handle. */
      start(view, event) {
        event.preventDefault();
        UiSplit.dragging = { view: view, originX: event.clientX, originWidth: UiSplit.state[view].width };
        document.getElementById(UiSplit.VIEWS[view].handle).classList.add("arrastrando");
        try {
          event.target.setPointerCapture(event.pointerId);
        } catch (err) {
          // Without pointer capture (synthetic events) the drag keeps working.
        }
      },

      /** While dragging, the width follows the pointer. */
      move(event) {
        if (!UiSplit.dragging) {
          return;
        }
        const drag = UiSplit.dragging;
        UiSplit.setWidth(drag.view, drag.originWidth + (event.clientX - drag.originX));
      },

      /** Releases the pointer and reports the width in the status bar. */
      stop(event) {
        if (!UiSplit.dragging) {
          return;
        }
        const drag = UiSplit.dragging;
        UiSplit.dragging = null;
        document.getElementById(UiSplit.VIEWS[drag.view].handle).classList.remove("arrastrando");
        try {
          event.target.releasePointerCapture(event.pointerId);
        } catch (err) {
          // Without capture there is nothing to release.
        }
        setStatus(I18n.t("split.widthStatus", {
          width: UiSplit.state[drag.view].width,
          min: UiSplit.MIN,
          max: UiSplit.maxWidth(drag.view),
        }));
      },

      /** Arrow keys to move the handle; Home and End, to the ends. */
      onKeydown(view, event) {
        const steps = { ArrowLeft: -UiSplit.STEP, ArrowRight: UiSplit.STEP };
        if (event.key in steps) {
          event.preventDefault();
          UiSplit.setWidth(view, UiSplit.state[view].width + steps[event.key]);
          return;
        }
        if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          UiSplit.setWidth(view, event.key === "Home" ? UiSplit.MIN : UiSplit.maxWidth(view));
        }
      },
    };

