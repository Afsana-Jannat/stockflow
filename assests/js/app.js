import { initializeStorage } from "./storage.js";

initializeStorage();

const navLinks = document.querySelectorAll(".nav-link");
const pageSections = document.querySelectorAll(".page-section");
const pageTitle = document.querySelector("#page-title");

navLinks.forEach((link) => {
    link.addEventListener("click", () => {
        const targetSection = link.dataset.section;

        navLinks.forEach((item) => {
            item.classList.remove("active");
        });

        pageSections.forEach((section) => {
            section.classList.remove("active");
        });

        link.classList.add("active");

        document
            .getElementById(targetSection)
            .classList.add("active");

        pageTitle.textContent = link.textContent.trim();
    });
});
