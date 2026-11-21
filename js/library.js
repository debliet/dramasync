const tabs = [...document.querySelectorAll(".library-tab")];

function selectTab(selectedTab) {
    tabs.forEach((tab) => {
        const isSelected = tab === selectedTab;
        const panel = document.getElementById(
            tab.getAttribute("aria-controls")
        );

        tab.setAttribute("aria-selected", String(isSelected));
        tab.tabIndex = isSelected ? 0 : -1;
        panel.hidden = !isSelected;
    });
}

tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
        selectTab(tab);
    });

    tab.addEventListener("keydown", (event) => {
        let nextIndex;

        switch (event.key) {
            case "ArrowRight":
                nextIndex = (index + 1) % tabs.length;
                break;
            case "ArrowLeft":
                nextIndex = (index - 1 + tabs.length) % tabs.length;
                break;
            case "Home":
                nextIndex = 0;
                break;
            case "End":
                nextIndex = tabs.length - 1;
                break;
            default:
                return;
        }

        event.preventDefault();
        selectTab(tabs[nextIndex]);
        tabs[nextIndex].focus();
    });
});


/* SAVED SERIES */

const LIBRARY_KEY = "dramasync-library";

function getSavedSeries() {
    try {
        const data = JSON.parse(
            localStorage.getItem(LIBRARY_KEY) || "[]"
        );

        return Array.isArray(data) ? data : [];
    } catch {
        return [];
    }
}

/* SERIES DETAILS FROM TMDB */

const SERIES_API_URL =
    "https://dramasync-api.lais-deboranasc.workers.dev/tv";

async function loadSeriesDetails(show, detailsElement) {
    try {
        const response = await fetch(
            `${SERIES_API_URL}/${show.id}`
        );

        if (!response.ok) {
            throw new Error("Unable to load series details");
        }

        const data = await response.json();

        const seasons = data.totalSeasons;
        const episodes = data.totalEpisodes;

        if (!Number.isInteger(seasons) ||
            !Number.isInteger(episodes)) {
            throw new Error("Invalid series details");
        }

        const seasonLabel =
            seasons === 1 ? "temporada" : "temporadas";

        const episodeLabel =
            episodes === 1 ? "episódio" : "episódios";

        detailsElement.textContent =
            `${seasons} ${seasonLabel} · ${episodes} ${episodeLabel} · Progresso não registrado`;

    } catch (error) {
        console.error("Error loading series details:", error);

        detailsElement.textContent =
            "Detalhes indisponíveis · Progresso não registrado";
    }
}

function renderSeries(list, shows, emptyMessage) {
    list.replaceChildren();

    if (shows.length === 0) {
        const message = document.createElement("li");
        message.className = "library-empty";
        message.textContent = emptyMessage;

        list.appendChild(message);
        return;
    }

    shows.forEach((show) => {
        const item = document.createElement("li");

        const card = document.createElement("article");
        card.className = "series-card";

        if (show.poster) {
            const poster = document.createElement("img");

            poster.className = "series-poster";
            poster.src = show.poster;
            poster.alt = `Pôster de ${show.title}`;
            poster.loading = "lazy";

            card.appendChild(poster);
        }

        const info = document.createElement("div");
        info.className = "series-info";

        const title = document.createElement("h2");
        title.className = "series-title";
        title.textContent = show.title;

        const details = document.createElement("p");
        details.className = "series-detail";

        details.textContent = show.year
            ? `Estreia: ${show.year} · Progresso não registrado`
            : "Progresso não registrado";

        
        const detailsLink = document.createElement("a");

        detailsLink.href =
            `series-details.html?id=${encodeURIComponent(show.id)}`;

        detailsLink.className = "series-button series-details-link";
        detailsLink.textContent = "Ver episódios";

        info.append(title, details, detailsLink);

        card.appendChild(info);

        item.appendChild(card);
        list.appendChild(item);

        loadSeriesDetails(show, details);
    });
}

const savedSeries = getSavedSeries();

renderSeries(
    document.querySelector("#watching-list"),
    savedSeries.filter((show) => show.status === "watching"),
    "Você ainda não adicionou nenhuma série."
);

renderSeries(
    document.querySelector("#completed-list"),
    savedSeries.filter((show) => show.status === "completed"),
    "Nenhuma série concluída ainda."
);

