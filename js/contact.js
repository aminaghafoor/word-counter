const contactForm = document.getElementById("contactForm");

if (contactForm) {
  const submitButton = document.getElementById("contactSubmit");
  const contactStatus = document.getElementById("contactStatus");

  contactForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!contactForm.reportValidity()) {
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Sending...";

    contactStatus.textContent = "";
    contactStatus.className = "";

    try {
      const response = await fetch(contactForm.action, {
        method: "POST",
        body: new FormData(contactForm),
        credentials: "same-origin",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to submit your message.");
      }

      contactStatus.textContent = result.message;
      contactStatus.className = "contact-success";

      contactForm.reset();
    } catch (error) {
      contactStatus.textContent =
        error.message || "Something went wrong. Please try again.";

      contactStatus.className = "contact-error";
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Send Message";
    }
  });
}
