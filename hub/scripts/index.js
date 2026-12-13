document.addEventListener("DOMContentLoaded", function () {
    // Wait a bit in case header is loaded dynamically
    setTimeout(() => {
        const homeLink = document.querySelector('.nav-menu a[href="index.html"]');
        
        if (homeLink) {
            homeLink.href = "https://rscpcalicut.org.in/"; // 🔁 your target site
        }
    }, 100); // delay helps if header-loader.js injects content
});
