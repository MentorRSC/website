/* ================= CONFIGURATION ================= */
const UPI_ID = "16050098000216@cnrb";
const AMOUNT = "1000";
const RECIPIENT_NAME = "Regional Science Centre & Plantarium, Calicut";
const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyQ2xEvub3F-d745TjU9P8phpeniGbAyuIM3MCEwA0Zweqo7FO2edeEAxq3hkOqIlnlSQ/exec";

let uploadedImageBase64 = "";
let submissionStarted = false;
let countdownInterval = null;

const upiIntentUrl =
 `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(RECIPIENT_NAME)}&am=${AMOUNT}&cu=INR`;

function showToast(message, isError = false) {
 const toast = document.createElement("div");
 toast.className = `toast-notification ${isError ? "toast-error" : ""}`;
 const icon = document.createElement("i");
 icon.className = `fas ${isError ? "fa-exclamation-circle" : "fa-check-circle"}`;
 const text = document.createElement("span");
 text.textContent = message;
 toast.append(icon, text);
 document.body.appendChild(toast);
 setTimeout(() => toast.remove(), 3500);
}

function generateQRCode() {
 const qrContainer = document.getElementById("qrcode");
 if (!qrContainer || !window.QRCode) {
  showToast("QR library could not load. Please use the UPI ID.", true);
  return;
 }
 qrContainer.innerHTML = "";
 new QRCode(qrContainer, {
  text: upiIntentUrl, width: 200, height: 200,
  colorDark: "#000000", colorLight: "#ffffff",
  correctLevel: QRCode.CorrectLevel.H
 });
}

function openUpiApp() {
 window.location.href = upiIntentUrl;
}

async function copyUpiId() {
 try {
  await navigator.clipboard.writeText(UPI_ID);
  showToast(`Copied: ${UPI_ID}`);
 } catch (err) {
  const textarea = document.createElement("textarea");
  textarea.value = UPI_ID;
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  showToast(copied ? `Copied: ${UPI_ID}` : "Could not copy UPI ID. Please copy it manually.", !copied);
 }
}

function validateFormPage() {
 const name = document.getElementById("name").value.trim();
 const email = document.getElementById("email").value.trim();
 const phone = document.getElementById("phone").value.trim();
 const dob = document.getElementById("dob").value;
 const paymentMode = document.getElementById("paymentMode").value;

 if (!name) { showToast("Please enter your full name.", true); return false; }
 if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast("Enter a valid email address.", true); return false; }
 if (!/^[6-9]\d{9}$/.test(phone)) { showToast("Enter a valid 10-digit Indian mobile number.", true); return false; }
 if (!dob) { showToast("Please select your date of birth.", true); return false; }
 if (new Date(dob + "T00:00:00") > new Date()) { showToast("Date of birth cannot be in the future.", true); return false; }
 if (!paymentMode) { showToast("Please select a payment mode.", true); return false; }
 return true;
}

/*
 * IMPORTANT:
 * This uses the existing hidden-iframe POST pattern so the static website
 * does not need cross-origin fetch access to Apps Script.
 * The iframe load event means the response navigation completed; it does
 * NOT prove that Apps Script appended the row successfully. See integration
 * note accompanying this file for the server-side confirmation limitation.
 */
function submitApplicationBeforePayment() {
 if (submissionStarted || !validateFormPage()) return;

 const photoInput = document.getElementById("photoUpload");
 const file = photoInput.files[0];

 if (file && file.size > 2 * 1024 * 1024) {
  showToast("Photo size should be less than 2MB.", true);
  return;
 }
 if (file && !["image/jpeg", "image/png"].includes(file.type)) {
  showToast("Only JPEG and PNG images are allowed.", true);
  return;
 }

 const proceedBtn = document.getElementById("proceedBtn");

 const send = () => {
  submissionStarted = true;
  proceedBtn.disabled = true;
  proceedBtn.innerHTML = '<span class="loading-spinner"></span> Saving application...';

  const now = new Date();
  const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const form = document.createElement("form");
  form.method = "POST";
  form.action = GOOGLE_SCRIPT_URL;
  form.target = "hidden_iframe";
  form.style.display = "none";

  const fields = {
   name: document.getElementById("name").value.trim(),
   email: document.getElementById("email").value.trim(),
   phone: document.getElementById("phone").value.trim(),
   dob: document.getElementById("dob").value,
   school: document.getElementById("school").value.trim(),
   paymentMode: document.getElementById("paymentMode").value,
   date: `${monthNames[now.getMonth()]} ${now.getFullYear()}`,
   timestamp: now.toLocaleString("en-IN"),
   membershipFee: "₹1000",
   applicationStatus: "Application Received - Payment Pending",
   paymentStatus: "Pending",
   photoUploaded: uploadedImageBase64 ? "Yes" : "No"
  };
  if (uploadedImageBase64) fields.photoData = uploadedImageBase64;

  Object.entries(fields).forEach(([key, value]) => {
   const input = document.createElement("input");
   input.type = "hidden";
   input.name = key;
   input.value = value;
   form.appendChild(input);
  });

  document.body.appendChild(form);

  const iframe = document.getElementById("hidden_iframe");
  let responseLoadHandled = false;
  const onIframeLoad = () => {
   if (responseLoadHandled) return;
   responseLoadHandled = true;
   iframe.removeEventListener("load", onIframeLoad);
   showPaymentPage();
   form.remove();
  };
  iframe.addEventListener("load", onIframeLoad);

  form.submit();

  /* Fallback: some browsers/web-app redirects may not fire a second iframe load.
     This fallback proceeds after the request has had time to complete, but is
     not a server-confirmed success. */
  setTimeout(() => {
   if (!responseLoadHandled) {
    iframe.removeEventListener("load", onIframeLoad);
    form.remove();
    showToast("Submission was sent, but its response could not be detected. Please check the sheet before retrying.", true);
    resetProceedButton();
   }
  }, 15000);
 };

 if (file) {
  const reader = new FileReader();
  reader.onload = e => {
   uploadedImageBase64 = e.target.result;
   send();
  };
  reader.onerror = () => {
   showToast("Could not read the selected photo. Please try again.", true);
   resetProceedButton();
  };
  reader.readAsDataURL(file);
 } else {
  uploadedImageBase64 = "";
  send();
 }
}

function resetProceedButton() {
 submissionStarted = false;
 const btn = document.getElementById("proceedBtn");
 btn.disabled = false;
 btn.innerHTML = '<i class="fas fa-arrow-right"></i> Proceed to Payment';
}

function showPaymentPage() {
 document.getElementById("formPage").classList.add("hidden");
 document.getElementById("nextPage").classList.remove("hidden");

 const mode = document.getElementById("paymentMode").value;
 document.getElementById("offlineSection").classList.toggle("hidden", mode !== "offline");
 document.getElementById("onlinePayment").classList.toggle("hidden", mode !== "online");

 if (mode === "online") setTimeout(generateQRCode, 100);
 window.scrollTo({ top: 0, behavior: "smooth" });
 showToast("Application submission request sent. Continue to payment.");
}

/* Payment-page buttons do not submit the application a second time. */
function finishPaymentStep(mode) {
 if (mode === "online") {
  showToast("Thank you. Your payment is pending verification by the Hub.");
 } else {
  showToast("Your application is recorded. Please pay at the Hub front desk.");
 }
 showWelcomePopup(document.getElementById("name").value.trim(), mode);
}

function showWelcomePopup(userName, paymentMode) {
 if (countdownInterval) clearInterval(countdownInterval);

 let countdown = 8;
 const modalOverlay = document.createElement("div");
 modalOverlay.className = "modal-overlay";

 const modal = document.createElement("div");
 modal.className = "welcome-modal";

 const icon = document.createElement("div");
 icon.className = "welcome-icon";
 icon.innerHTML = '<i class="fas fa-hand-sparkles"></i>';

 const heading = document.createElement("h2");
 heading.textContent = "🎉 Thank You! 🎉";

 const subheading = document.createElement("h3");
 subheading.textContent = `Hello, ${userName}!`;

 const paragraph = document.createElement("p");
 paragraph.textContent = paymentMode === "online"
  ? "Your application has been recorded. Your payment is awaiting verification by the Innovation Hub team."
  : "Your application has been recorded. Please complete your membership fee payment at the Hub front desk.";

 const timer = document.createElement("div");
 timer.className = "countdown-timer";
 timer.textContent = countdown;

 const redirectText = document.createElement("p");
 redirectText.textContent = "Returning to homepage in 8 seconds";

 const buttons = document.createElement("div");
 buttons.className = "modal-buttons";

 const stayBtn = document.createElement("button");
 stayBtn.className = "modal-btn modal-btn-secondary";
 stayBtn.innerHTML = '<i class="fas fa-times"></i> Stay Here';

 const goBtn = document.createElement("button");
 goBtn.className = "modal-btn modal-btn-primary";
 goBtn.innerHTML = '<i class="fas fa-arrow-right"></i> Go Now';

 buttons.append(stayBtn, goBtn);
 modal.append(icon, heading, subheading, paragraph, timer, redirectText, buttons);
 modalOverlay.appendChild(modal);
 document.body.appendChild(modalOverlay);

 const goHome = () => {
  clearInterval(countdownInterval);
  window.location.href = "https://innovationhub.pages.dev/";
 };

 countdownInterval = setInterval(() => {
  countdown--;
  timer.textContent = countdown;
  redirectText.textContent = `Returning to homepage in ${countdown} seconds`;
  if (countdown <= 0) goHome();
 }, 1000);

 goBtn.addEventListener("click", goHome);
 stayBtn.addEventListener("click", () => {
  clearInterval(countdownInterval);
  modalOverlay.remove();
 });
 modalOverlay.addEventListener("click", e => {
  if (e.target === modalOverlay) {
   clearInterval(countdownInterval);
   modalOverlay.remove();
  }
 });
}

/* Photo preview and Base64 preparation */
document.getElementById("photoUpload").addEventListener("change", function(e) {
 const file = e.target.files[0];
 const preview = document.getElementById("photoPreview");
 uploadedImageBase64 = "";

 if (!file) {
  preview.style.display = "none";
  preview.removeAttribute("src");
  return;
 }
 if (file.size > 2 * 1024 * 1024) {
  showToast("Photo size should be less than 2MB.", true);
  this.value = "";
  preview.style.display = "none";
  return;
 }
 if (!["image/jpeg", "image/png"].includes(file.type)) {
  showToast("Only JPEG and PNG images are allowed.", true);
  this.value = "";
  preview.style.display = "none";
  return;
 }
 const reader = new FileReader();
 reader.onload = event => {
  preview.src = event.target.result;
  preview.style.display = "block";
 };
 reader.readAsDataURL(file);
});

document.getElementById("proceedBtn").addEventListener("click", submitApplicationBeforePayment);

/* Keep the original function names available if other page scripts call them. */
window.openUpiApp = openUpiApp;
window.copyUpiId = copyUpiId;
