// Demo Google Sign-In for client dashboard

document.addEventListener("DOMContentLoaded", function () {
  const googleBtn = document.getElementById("cdGoogleBtn");
  const getStartedTopBtn = document.getElementById("cdGetStartedTopBtn");

  function demoGoogleSignIn() {
    // Simulate Google sign-in
    alert("Google Sign-In Successful");

    // After simulated sign-in, redirect to actual client home page
    // home.html is inside the /client folder
    window.location.href = "client/home.html";
  }

  if (googleBtn) {
    googleBtn.addEventListener("click", demoGoogleSignIn);
  }

  if (getStartedTopBtn) {
    getStartedTopBtn.addEventListener("click", demoGoogleSignIn);
  }
});