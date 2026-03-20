// Demo JS – logout + accept/reject + edit/remove

document.addEventListener("DOMContentLoaded", function () {
  const logoutBtn = document.getElementById("pdLogoutBtn");
  const requestsList = document.getElementById("pdRequestsList");
  const servicesGrid = document.getElementById("pdServicesGrid");

  // Logout → alert + redirect back to provider login
  logoutBtn.addEventListener("click", function () {
    alert("Logged out successfully");
    // in provider/ la irundhu, same folder login.html ku
    window.location.href = "login.html";
  });

  // Accept / Reject buttons (requests)
  requestsList.addEventListener("click", function (event) {
    const target = event.target;
    if (target.classList.contains("pd-btn-accept")) {
      const label = target.getAttribute("data-request") || "this request";
      alert("Request Accepted: " + label);
    }
    if (target.classList.contains("pd-btn-reject")) {
      const label = target.getAttribute("data-request") || "this request";
      alert("Request Rejected: " + label);
    }
  });

  // Edit / Remove buttons (services)
  servicesGrid.addEventListener("click", function (event) {
    const target = event.target;
    if (target.classList.contains("pd-btn-edit")) {
      const service = target.getAttribute("data-service") || "this service";
      alert("Edit clicked for: " + service + " (demo only)");
    }
    if (target.classList.contains("pd-btn-remove")) {
      const service = target.getAttribute("data-service") || "this service";
      alert("Remove clicked for: " + service + " (demo only)");
    }
  });
});