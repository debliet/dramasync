
/* ==================================
   LIBRARY TABS
================================== */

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

/* ==================================
   SUPABASE LIBRARY
================================== */

const libraryClient = window.supabaseClient;

const watchingList = document.querySelector("#watching-list");
const completedList = document.querySelector("#completed-list");

let libraryItems = [];
let currentUserId = null;

/* ==================================
   SERIES DETAILS FROM TMDB
================================== */

const SERIES_API_URL =
    "https://dramasync-api.lais-deboranasc.workers.dev/tv";

/* ==================================
   SERIES DETAILS AND PROGRESS
================================== */

async function loadSeriesDetails(
    show,
    detailsElement,
    progressElement,
    titleElement
) {
    try {
        const response = await fetch(
            `${SERIES_API_URL}/${show.tmdb_id}`
        );

        if (!response.ok) {
            throw new Error("Falha ao carregar detalhes.");
        }

        const data = await response.json();

        const seasons = data.totalSeasons;
        const episodes = data.totalEpisodes;
        const year = data.firstAirDate?.slice(0, 4);

        titleElement.textContent = year
            ? `${show.title} (${year})`
            : show.title;

        if (
            !Number.isInteger(seasons) ||
            !Number.isInteger(episodes)
        ) {
            throw new Error("Detalhes inválidos.");
        }

        const { count, error } = await libraryClient
            .from("watched_episodes")
            .select("*", {
                count: "exact",
                head: true
            })
            .eq("user_id", currentUserId)
            .eq("tmdb_id", show.tmdb_id);

        if (error) throw error;

        const watched = count ?? 0;

        const seasonLabel =
            seasons === 1 ? "temporada" : "temporadas";

        detailsElement.textContent =
            `${seasons} ${seasonLabel} · ` +
            `${watched}/${episodes} episódios`;

        progressElement.max = Math.max(episodes, 1);
        progressElement.value = Math.min(watched, episodes);

    } catch (error) {
        console.error("Error loading series details:", error);

        detailsElement.textContent =
            "Detalhes ou progresso indisponíveis";

        progressElement.max = 1;
        progressElement.value = 0;
    }
}

/* ==================================
   REMOVE SERIES
================================== */

async function removeSeries(show, removeButton) {
    const confirmed = window.confirm(
        `Remover "${show.title}" da sua biblioteca?\n\n` +
        "Os episódios assistidos e comentários associados " +
        "no banco também serão excluídos."
    );

    if (!confirmed) return;

    removeButton.disabled = true;
    removeButton.textContent = "Removendo...";

    try {
        const { data, error } = await libraryClient
            .from("library_items")
            .delete()
            .eq("id", show.id)
            .eq("user_id", currentUserId)
            .select("id");

        if (error) throw error;

        if (!data || data.length === 0) {
            throw new Error(
                "A série não foi encontrada na sua biblioteca."
            );
        }

        libraryItems = libraryItems.filter(
            (item) => item.id !== show.id
        );

        renderLibrary();

    } catch (error) {
        console.error("Remove series error:", error);

        removeButton.disabled = false;
        removeButton.textContent = "Remover";

        window.alert(
            "Não foi possível remover a série. Tente novamente."
        );
    }
}

/* ==================================
   RENDER SERIES
================================== */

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

        if (show.poster_url) {
            const poster = document.createElement("img");

            poster.className = "series-poster";
            poster.src = show.poster_url;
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
        details.textContent = "Carregando detalhes...";


        const progressBar = document.createElement("progress");
        progressBar.className = "series-progress-bar";
        progressBar.max = 1;
        progressBar.value = 0;
        progressBar.setAttribute(
            "aria-label",
            `Progresso de ${show.title}`
        );

        /* EPISODES LINK */

        const detailsLink = document.createElement("a");

        detailsLink.href =
            `series-details.html?id=${encodeURIComponent(show.tmdb_id)}`;

        detailsLink.className =
            "series-button series-details-link";

        detailsLink.textContent = "Ver episódios";

        
        const actions = document.createElement("div");
        actions.className = "series-actions";

        actions.appendChild(detailsLink);


                info.append(title, details, progressBar, actions);
                card.appendChild(info);

                item.appendChild(card);
                list.appendChild(item);

                loadSeriesDetails(show, details, progressBar, title);
            });
        }

/* ==================================
   RENDER LIBRARY
================================== */

function renderLibrary() {
    renderSeries(
        watchingList,
        libraryItems.filter(
            (show) => show.status === "watching"
        ),
        "Você ainda não adicionou nenhuma série."
    );

    renderSeries(
        completedList,
        libraryItems.filter(
            (show) => show.status === "completed"
        ),
        "Nenhuma série concluída ainda."
    );
}

/* ==================================
   LOAD LIBRARY FROM SUPABASE
================================== */

async function loadLibrary() {
    watchingList.textContent = "Carregando suas séries...";
    completedList.textContent = "Carregando suas séries...";

    try {
        if (!libraryClient) {
            throw new Error("Supabase não está disponível.");
        }

        const {
            data: { user },
            error: authError
        } = await libraryClient.auth.getUser();

        if (authError || !user) {
            window.location.replace("index.html");
            return;
        }

        currentUserId = user.id;

        const { data, error } = await libraryClient
            .from("library_items")
            .select("id, tmdb_id, title, poster_url, status")
            .eq("user_id", currentUserId)
            .order("created_at", { ascending: false });

        if (error) throw error;

        libraryItems = data || [];

        renderLibrary();

    } catch (error) {
        console.error("Load library error:", error);

        const message =
            "Não foi possível carregar suas séries.";

        watchingList.textContent = message;
        completedList.textContent = message;
    }
}

/* ==================================
   INITIALIZE
================================== */

loadLibrary();