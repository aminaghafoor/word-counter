document.addEventListener("DOMContentLoaded", () => {
  const menuToggle = document.getElementById("mobile-menu-toggle");
  const mainNav = document.getElementById("main-nav");
  const formatterDropdown = document.querySelector(".nav-dropdown");
  const formatterToggle = document.querySelector(".nav-dropdown-toggle");

  if (!menuToggle || !mainNav) return;

  function closeFormatterDropdown() {
    if (!formatterDropdown || !formatterToggle) return;

    formatterDropdown.classList.remove("is-open");
    formatterToggle.setAttribute("aria-expanded", "false");
  }

  function closeMobileMenu() {
    mainNav.classList.remove("is-open");
    menuToggle.classList.remove("is-active");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation menu");
    closeFormatterDropdown();
  }

  menuToggle.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("is-open");

    menuToggle.classList.toggle("is-active", isOpen);
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute(
      "aria-label",
      isOpen ? "Close navigation menu" : "Open navigation menu",
    );

    if (!isOpen) closeFormatterDropdown();
  });

  if (formatterDropdown && formatterToggle) {
    formatterToggle.setAttribute("aria-expanded", "false");

    formatterToggle.addEventListener("click", () => {
      const isOpen = formatterDropdown.classList.toggle("is-open");

      formatterToggle.setAttribute("aria-expanded", String(isOpen));
    });

    document.addEventListener("click", (event) => {
      if (!formatterDropdown.contains(event.target)) {
        closeFormatterDropdown();
      }
    });
  }

  mainNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMobileMenu);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMobileMenu();
    }
  });

  // Close the mobile menu if the screen becomes desktop-sized.
  window.addEventListener("resize", () => {
    if (window.innerWidth > 650) {
      closeMobileMenu();
    }
  });
});
