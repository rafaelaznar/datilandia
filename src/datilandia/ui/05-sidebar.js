/* datilandia · ui · 05-sidebar (index.html 22814-22935) */
"use strict";

    /* =====================================================================
       6d · WIDTH OF THE LEFT COLUMN
       By dragging the handle (or with the arrow keys, when it has the
       focus) the sidebar is widened or narrowed between a minimum and a
       maximum.
       ===================================================================== */

    const UiSidebar = {
      /** Minimum and starting width and arrow step, in pixels. */
      MIN: 140,
      DEFAULT: 480,
      STEP: 16,

      /** Current width and drag state. */
      ancho: 480,
      arrastrando: false,
      originX: 0,
      originAncho: 0,
      /** Whether the window listener that re-clamps the width is wired. */
      resizeWired: false,

      /** Widest width allowed for a window of that width: half of it, and
       *  never below the minimum. The maximum follows the window, so the
       *  left column can grow with a big screen and is narrowed again when
       *  the window shrinks. */
      maxWidth(viewport = window.innerWidth) {
        return Math.max(UiSidebar.MIN, Math.floor(viewport / 2));
      },

      /** Widest width allowed right now: half the window. */
      get MAX() {
        return UiSidebar.maxWidth();
      },

      /** Wires the handle: pointer drag, arrow keys and double click. */
      bind() {
        const handle = document.getElementById("separador-sidebar");
        handle.addEventListener("pointerdown", (event) => UiSidebar.start(event));
        handle.addEventListener("pointermove", (event) => UiSidebar.move(event));
        handle.addEventListener("pointerup", (event) => UiSidebar.stop(event));
        handle.addEventListener("pointercancel", (event) => UiSidebar.stop(event));
        handle.addEventListener("dblclick", () => UiSidebar.setWidth(UiSidebar.DEFAULT));
        handle.addEventListener("keydown", (event) => UiSidebar.onKeydown(event));
        UiSidebar.setWidth(UiSidebar.DEFAULT);
        if (!UiSidebar.resizeWired) {
          UiSidebar.resizeWired = true;
          window.addEventListener("resize", () => UiSidebar.fit());
        }
      },

      /** Applies a width, clamped between the minimum and the maximum. Returns
       *  the width actually applied. */
      setWidth(pixels) {
        const ancho = Math.min(Math.max(Math.round(pixels), UiSidebar.MIN), UiSidebar.MAX);
        UiSidebar.ancho = ancho;
        document.getElementById("sidebar").style.width = `${ancho}px`;
        const handle = document.getElementById("separador-sidebar");
        handle.setAttribute("aria-valuenow", String(ancho));
        handle.setAttribute("aria-valuemin", String(UiSidebar.MIN));
        handle.setAttribute("aria-valuemax", String(UiSidebar.MAX));
        return ancho;
      },

      /** After a resize: if the window is narrower, half of it may be less
       *  than the current width, so the column is clamped to the new maximum
       *  (and the handle announces it). */
      fit() {
        UiSidebar.setWidth(UiSidebar.ancho);
      },

      /** Starts the drag: it remembers where it began. */
      start(event) {
        event.preventDefault();
        UiSidebar.arrastrando = true;
        UiSidebar.originX = event.clientX;
        UiSidebar.originAncho = UiSidebar.ancho;
        document.getElementById("separador-sidebar").classList.add("arrastrando");
        try {
          event.target.setPointerCapture(event.pointerId);
        } catch (err) {
          // Without pointer capture (synthetic events) the drag keeps working.
        }
      },

      /** While dragging, the width follows the pointer. */
      move(event) {
        if (!UiSidebar.arrastrando) {
          return;
        }
        UiSidebar.setWidth(UiSidebar.originAncho + (event.clientX - UiSidebar.originX));
      },

      /** Releases the pointer and reports the width in the status bar. */
      stop(event) {
        if (!UiSidebar.arrastrando) {
          return;
        }
        UiSidebar.arrastrando = false;
        document.getElementById("separador-sidebar").classList.remove("arrastrando");
        try {
          event.target.releasePointerCapture(event.pointerId);
        } catch (err) {
          // Without capture there is nothing to release.
        }
        setStatus(I18n.t("sidebar.widthStatus", { width: UiSidebar.ancho, min: UiSidebar.MIN, max: UiSidebar.MAX }));
      },

      /** Arrow keys to move the handle; Home and End, to the ends. */
      onKeydown(event) {
        const saltos = { ArrowLeft: -UiSidebar.STEP, ArrowRight: UiSidebar.STEP };
        if (event.key in saltos) {
          event.preventDefault();
          UiSidebar.setWidth(UiSidebar.ancho + saltos[event.key]);
          return;
        }
        if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          UiSidebar.setWidth(event.key === "Home" ? UiSidebar.MIN : UiSidebar.MAX);
        }
      },
    };

