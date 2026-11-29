(function () {
  "use strict";

  var header = document.querySelector("header.top");
  var toggle = document.querySelector("[data-nav-toggle]");
  var nav = document.getElementById("od-main-nav");
  if (!header || !toggle || !nav) return;

  function setOpen(open) {
    header.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  toggle.addEventListener("click", function (event) {
    event.stopPropagation();
    setOpen(!header.classList.contains("nav-open"));
  });

  document.addEventListener("click", function (event) {
    if (!header.classList.contains("nav-open")) return;
    if (!event.target.closest("header.top")) setOpen(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      setOpen(false);
      toggle.focus();
    }
  });

  nav.addEventListener("click", function (event) {
    if (event.target.closest("a")) setOpen(false);
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth > 1180) setOpen(false);
  });
})();
