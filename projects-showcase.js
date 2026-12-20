/* Live Projects showcase: one stage + draggable project reel, driven by the same
   Firebase/catalog project data as the hidden legacy grid. */
(() => {
    const section = document.getElementById("project-showcase");
    if (!section) return;

    const shell = document.getElementById("ps-stage-shell");
    const media = document.getElementById("ps-stage-media");
    const image = document.getElementById("ps-stage-image");
    const monogram = document.getElementById("ps-stage-monogram");
    const indexLabel = document.getElementById("ps-stage-index");
    const category = document.getElementById("ps-category");
    const title = document.getElementById("ps-title");
    const desc = document.getElementById("ps-desc");
    const tools = document.getElementById("ps-tools");
    const link = document.getElementById("ps-link");
    const detailsButton = document.getElementById("ps-details");
    const rail = document.getElementById("ps-rail");
    const progress = document.getElementById("ps-progress");
    const counter = document.getElementById("ps-counter");
    const count = document.getElementById("ps-count");
    const prev = document.getElementById("ps-prev");
    const next = document.getElementById("ps-next");
    const stageContent = document.getElementById("ps-stage-content");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const pad = (value) => String(value).padStart(2, "0");
    let projects = [];
    let current = 0;
    let dragging = false;
    let rendered = false;

    const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[ch]));
    const safeUrl = (value) => {
        const url = String(value || "").trim();
        if (window.PortfolioEditor?.safeURL) return window.PortfolioEditor.safeURL(url) ? url : "";
        return /^(https?:|\/|\.\/|\.\.\/|#|mailto:|tel:)/i.test(url) ? url : "";
    };
    const slug = (value) => String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const titleOf = (project) => window.getProjectDisplayTitle ? window.getProjectDisplayTitle(project) : (project.title || "Untitled Project");
    const descriptionOf = (project) => window.getProjectCardDescription ? window.getProjectCardDescription(project) : (project.description || "");
    const initialsOf = (project) => window.getProjectInitials ? window.getProjectInitials(project) : titleOf(project).slice(0, 2).toUpperCase();
    const dedupeKey = (project) => window.getProjectDedupeKey ? window.getProjectDedupeKey(project) : slug(titleOf(project));

    const normalize = (project) => {
        const key = dedupeKey(project);
        const approved = (window.PortfolioProjectCatalog || []).find((item) => dedupeKey(item) === key);
        const candidateImage = project.imageUrl || project.coverImage || "";
        const imageUrl = window.PortfolioProjectPolicy?.imageURL ? window.PortfolioProjectPolicy.imageURL(candidateImage) : candidateImage;
        const toolList = window.PortfolioEditor?.list ? window.PortfolioEditor.list(project.tools) : (Array.isArray(project.tools) ? project.tools : []);
        const tags = Array.isArray(project.tags) ? project.tags : [];
        const linkChoices = [
            ["link", project.link],
            ["live", project.liveUrl],
            ["github", project.githubUrl],
            ["portfolio", project.portfolioUrl],
        ];
        const found = linkChoices.find(([, value]) => safeUrl(value));
        const href = found ? safeUrl(found[1]) : "";
        const label = found ? ({ github: "GitHub ↗", portfolio: "Portfolio ↗", live: "Open site ↗" }[found[0]] || "Open project ↗") : "";
        return {
            raw: project,
            details: { ...project, caseStudyUrl: "" },
            title: titleOf(project),
            category: approved?.category || project.category || "Project",
            description: descriptionOf(project),
            tools: toolList.length ? toolList.slice(0, 4) : tags.slice(0, 3),
            image: imageUrl,
            monogram: initialsOf(project),
            link: href,
            linkLabel: label,
            key,
        };
    };

    const ordered = (list) => {
        let result = Array.isArray(list) ? [...list] : [];
        result = result.filter((project) => !window.PortfolioProjectPolicy?.isListed || window.PortfolioProjectPolicy.isListed(project));
        if (window.enrichProjectForDisplay) result = result.map(window.enrichProjectForDisplay);
        if (window.projectDisplayRank) result.sort((a, b) => window.projectDisplayRank(a) - window.projectDisplayRank(b));
        return result;
    };

    const paint = (project) => {
        if (project.image) {
            media.classList.remove("is-monogram");
            image.hidden = false;
            image.src = project.image;
            image.alt = `${project.title} preview`;
            monogram.hidden = true;
        } else {
            media.classList.add("is-monogram");
            image.hidden = true;
            image.removeAttribute("src");
            monogram.hidden = false;
            monogram.textContent = project.monogram;
        }
        indexLabel.textContent = `${pad(current + 1)} / ${pad(projects.length)}`;
        counter.textContent = `${pad(current + 1)} / ${pad(projects.length)}`;
        category.textContent = project.category;
        title.textContent = project.title;
        desc.textContent = project.description;
        tools.innerHTML = project.tools.map((tool) => `<span>${escape(tool)}</span>`).join("");
        link.hidden = !project.link;
        if (project.link) {
            link.href = project.link;
            link.textContent = project.linkLabel;
            if (/^https?:/i.test(project.link)) {
                link.target = "_blank";
                link.rel = "noopener noreferrer";
            } else {
                link.removeAttribute("target");
                link.removeAttribute("rel");
            }
        }
        progress.style.width = `${((current + 1) / projects.length) * 100}%`;
        detailsButton.hidden = !project.details;
    };

    const animateSwap = (direction) => {
        if (reduce) return;
        const from = direction < 0 ? "inset(0 100% 0 0)" : "inset(0 0 0 100%)";
        media.animate([
            { clipPath: from, opacity: 0.4 },
            { clipPath: "inset(0 0 0 0)", opacity: 1 },
        ], { duration: 480, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
        [category, title, desc, tools].forEach((el, index) => {
            el.animate([
                { opacity: 0, transform: "translateY(14px)" },
                { opacity: 1, transform: "translateY(0)" },
            ], { duration: 460, delay: 60 + index * 45, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" });
        });
    };

    const select = (index, options = {}) => {
        if (!projects.length) return;
        const nextIndex = ((index % projects.length) + projects.length) % projects.length;
        if (nextIndex === current && !options.force) return;
        const direction = options.direction ?? (nextIndex > current ? 1 : -1);
        current = nextIndex;
        Array.from(rail.children).forEach((button, i) => {
            const active = i === current;
            button.setAttribute("aria-selected", String(active));
            button.setAttribute("tabindex", active ? "0" : "-1");
        });
        paint(projects[current]);
        if (options.animate !== false) animateSwap(direction);
        if (options.scroll) centerRail(current);
        if (options.updateHash) {
            const nextHash = `#project-${projects[current].key}`;
            if (location.hash !== nextHash) history.replaceState(null, "", nextHash);
        }
    };

    const centerRail = (index) => {
        const active = rail.children[index];
        if (!active) return;
        const railRect = rail.getBoundingClientRect();
        const itemRect = active.getBoundingClientRect();
        const target = rail.scrollLeft + (itemRect.left - railRect.left) - (rail.clientWidth - itemRect.width) / 2;
        rail.scrollTo({ left: Math.max(0, target), behavior: reduce ? "auto" : "smooth" });
    };

    const buildRail = () => {
        rail.replaceChildren();
        projects.forEach((project, index) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "rail-item";
            button.setAttribute("role", "tab");
            button.setAttribute("aria-selected", "false");
            button.setAttribute("tabindex", "-1");
            button.setAttribute("aria-label", project.title);
            button.innerHTML = project.image
                ? `<span class="rail-thumb"><img src="${escape(project.image)}" alt="" loading="lazy" /></span><span class="rail-title">${escape(project.title)}</span>`
                : `<span class="rail-thumb is-monogram">${escape(project.monogram)}</span><span class="rail-title">${escape(project.title)}</span>`;
            button.addEventListener("pointerenter", () => { if (!dragging) select(index, { scroll: false }); });
            button.addEventListener("focus", () => select(index, { scroll: false }));
            button.addEventListener("click", () => { if (!dragging) select(index, { scroll: true, force: true, updateHash: true }); });
            button.addEventListener("keydown", (event) => {
                if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                event.preventDefault();
                const offset = event.key === "ArrowRight" ? 1 : -1;
                select(index + offset, { scroll: true, direction: offset, updateHash: true });
                const nextButton = rail.children[(index + offset + projects.length) % projects.length];
                nextButton?.focus();
            });
            rail.append(button);
        });
    };

    const hashKey = () => {
        const raw = decodeURIComponent(location.hash || "").replace(/^#/, "");
        if (!raw) return "";
        const key = raw.replace(/^(case-study|project)-/, "");
        return key === "politeload" ? "coursecarry" : key;
    };

    const selectFromHash = () => {
        const key = hashKey();
        if (!key) return -1;
        return projects.findIndex((project) => project.key === key || project.raw.id === key || project.raw.id === rawIdForHash(key));
    };

    const rawIdForHash = (key) => ({ echoworks: "echoworks-training-platform", coursecarry: "politeload-course-download-utility" }[key] || key);

    const render = (list) => {
        const previousKey = projects[current]?.key;
        projects = ordered(list).map(normalize).filter((project) => !window.PortfolioProjectPolicy?.isListed || window.PortfolioProjectPolicy.isListed(project.raw));
        if (!projects.length) return;
        count.textContent = `${projects.length} projects`;
        buildRail();
        let nextIndex = projects.findIndex((project) => project.key === previousKey);
        if (nextIndex < 0) nextIndex = Math.max(0, selectFromHash());
        if (nextIndex < 0) nextIndex = 0;
        current = -1;
        select(nextIndex, { animate: false, force: true, scroll: false });
        rail.scrollLeft = 0;
        window.requestAnimationFrame(() => { if (location.hash) centerRail(current); });
        rendered = true;
    };

    prev.addEventListener("click", () => select(current - 1, { scroll: true, direction: -1, updateHash: true }));
    next.addEventListener("click", () => select(current + 1, { scroll: true, direction: 1, updateHash: true }));

    detailsButton.addEventListener("click", () => {
        if (projects[current] && window.openProjectDetails) window.openProjectDetails(projects[current].details);
    });

    /* Drag the reel, with light inertia and snapping */
    let dragStartX = 0;
    let dragStartScroll = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let moved = false;
    let frame = 0;

    const settle = () => {
        frame = 0;
        const center = rail.scrollLeft + rail.clientWidth / 2;
        let closest = 0;
        let distance = Infinity;
        Array.from(rail.children).forEach((child, index) => {
            const childCenter = child.offsetLeft + child.offsetWidth / 2;
            const delta = Math.abs(childCenter - center);
            if (delta < distance) { distance = delta; closest = index; }
        });
        select(closest, { scroll: true, animate: true, updateHash: true });
        rail.classList.remove("is-dragging");
    };

    const glide = () => {
        if (Math.abs(velocity) < 0.4) { settle(); return; }
        rail.scrollLeft += velocity;
        velocity *= 0.92;
        frame = window.requestAnimationFrame(glide);
    };

    rail.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        dragging = true;
        moved = false;
        dragStartX = event.clientX;
        dragStartScroll = rail.scrollLeft;
        lastX = event.clientX;
        lastTime = performance.now();
        velocity = 0;
        try { rail.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    });

    rail.addEventListener("pointermove", (event) => {
        if (!dragging) return;
        const dx = event.clientX - dragStartX;
        if (Math.abs(dx) > 5) {
            moved = true;
            rail.classList.add("is-dragging");
        }
        rail.scrollLeft = dragStartScroll - dx;
        const now = performance.now();
        const dt = Math.max(8, now - lastTime);
        velocity = -((event.clientX - lastX) / dt) * 16;
        lastX = event.clientX;
        lastTime = now;
    });

    const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        if (moved) {
            window.cancelAnimationFrame(frame);
            frame = window.requestAnimationFrame(glide);
        } else {
            rail.classList.remove("is-dragging");
        }
    };

    rail.addEventListener("pointerup", endDrag);
    rail.addEventListener("pointercancel", endDrag);
    rail.addEventListener("click", (event) => {
        if (moved) { event.preventDefault(); event.stopPropagation(); moved = false; }
    }, true);

    /* Swipe the stage */
    let swipeStart = null;
    shell.addEventListener("pointerdown", (event) => {
        if (event.target.closest("a, button")) return;
        swipeStart = { x: event.clientX, y: event.clientY };
    });
    shell.addEventListener("pointerup", (event) => {
        if (!swipeStart) return;
        const dx = event.clientX - swipeStart.x;
        const dy = event.clientY - swipeStart.y;
        swipeStart = null;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) {
            select(current + (dx < 0 ? 1 : -1), { scroll: true, direction: dx < 0 ? 1 : -1, updateHash: true });
        }
    });
    shell.addEventListener("pointercancel", () => { swipeStart = null; });

    /* Subtle image parallax */
    if (fine && !reduce) {
        shell.addEventListener("pointermove", (event) => {
            if (event.target.closest("a, button")) return;
            const rect = shell.getBoundingClientRect();
            const x = (event.clientX - rect.left) / rect.width - 0.5;
            const y = (event.clientY - rect.top) / rect.height - 0.5;
            media.style.setProperty("--px", `${x * -10}px`);
            media.style.setProperty("--py", `${y * -8}px`);
        });
        shell.addEventListener("pointerleave", () => {
            media.style.setProperty("--px", "0px");
            media.style.setProperty("--py", "0px");
        });
    }

    document.addEventListener("portfolio:projects-rendered", (event) => {
        render(event.detail?.projects || []);
    });

    window.addEventListener("hashchange", () => {
        const index = selectFromHash();
        if (index < 0) return;
        select(index, { animate: true, updateHash: false });
        centerRail(index);
        section.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    });

    const starter = () => window.PortfolioProjectCatalog || [];
    const initial = ordered(starter()).map(normalize);
    if (initial.length) {
        projects = initial;
        count.textContent = `${projects.length} projects`;
        buildRail();
        const hashIndex = selectFromHash();
        current = -1;
        select(hashIndex >= 0 ? hashIndex : 0, { animate: false, force: true, scroll: false });
        rail.scrollLeft = 0;
        if (hashIndex >= 0) window.setTimeout(() => section.scrollIntoView({ block: "start" }), 0);
        rendered = true;
    }
})();
