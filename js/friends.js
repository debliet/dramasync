/* ==================================
   FRIENDS TABS
================================== */

const tabs = [...document.querySelectorAll(".friends-tab")];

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
   OPEN REQUESTS FROM NOTIFICATIONS
================================== */

if (window.location.hash === "#requests") {
    const requestsTab =
        document.querySelector("#requests-tab");

    if (requestsTab) {
        selectTab(requestsTab);
    }
}

/* ==================================
   SUPABASE AND ELEMENTS
================================== */

const friendsClient = window.supabaseClient;

const friendsList = document.querySelector("#friends-list");
const requestsList = document.querySelector("#requests-list");
const searchResults = document.querySelector("#friend-search-results");

const friendsFeedback = document.querySelector("#friends-feedback");
const requestsFeedback = document.querySelector("#requests-feedback");
const searchFeedback = document.querySelector("#friend-search-feedback");
const searchInput = document.querySelector("#friend-search");

let currentUserId = null;
let friendships = [];
let profilesById = new Map();
let searchedProfiles = [];

let searchTimer = null;
let searchVersion = 0;

/* ==================================
   HELPERS
================================== */

function getOtherUserId(friendship) {
    return friendship.requester_id === currentUserId
        ? friendship.recipient_id
        : friendship.requester_id;
}

function addEmptyMessage(list, message) {
    list.replaceChildren();

    const item = document.createElement("li");
    item.className = "friends-message";
    item.textContent = message;

    list.appendChild(item);
}

function createFriendItem(profile, note = "") {
    const item = document.createElement("li");
    item.className = "friend-item";

    const displayName =
        profile?.display_name || profile?.username || "Usuário";

    const avatar = document.createElement("div");
    avatar.className = "friend-avatar";
    avatar.setAttribute("aria-hidden", "true");

    const initial = displayName.charAt(0).toUpperCase();

    // Show the initial while the photo loads
    avatar.textContent = initial;

    if (profile?.avatar_path) {
        const { data } = friendsClient.storage
            .from("avatars")
            .getPublicUrl(profile.avatar_path);

        const image = document.createElement("img");

        image.alt = "";

        image.addEventListener("load", () => {
            avatar.replaceChildren(image);
        });

        image.addEventListener("error", () => {
            avatar.textContent = initial;
        });

        image.src = data.publicUrl;
    }

    const info = document.createElement("div");
    info.className = "friend-info";

    const name = document.createElement("span");
    name.className = "friend-name";
    name.textContent = displayName;

    const username = document.createElement("span");
    username.className = "friend-username";
    username.textContent = profile?.username
        ? `@${profile.username}`
        : "";

    info.append(name, username);

    if (note) {
        const status = document.createElement("small");
        status.className = "friend-status";
        status.textContent = note;
        info.appendChild(status);
    }

    const actions = document.createElement("div");
    actions.className = "friend-actions";

    item.append(avatar, info, actions);

    return { item, actions };
}

function createActionButton(label, callback, disabled = false) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "friend-action-button";
    button.textContent = label;
    button.disabled = disabled;

    if (callback) {
        button.addEventListener("click", () => callback(button));
    }

    return button;
}

/* ==================================
   LOAD FRIENDSHIPS
================================== */

async function loadFriendships() {
    const { data, error } = await friendsClient
        .from("friendships")
        .select("id, requester_id, recipient_id, status")
        .or(
            `requester_id.eq.${currentUserId},` +
            `recipient_id.eq.${currentUserId}`
        );

    if (error) throw error;

    const rows = data || [];

    const otherUserIds = [
        ...new Set(rows.map(getOtherUserId))
    ];

    let profiles = [];

    if (otherUserIds.length > 0) {
        const result = await friendsClient
            .from("profiles")
            .select("id, display_name, username, avatar_path")
            .in("id", otherUserIds);

        if (result.error) throw result.error;

        profiles = result.data || [];
    }

    friendships = rows;

    profilesById = new Map(
        profiles.map((profile) => [profile.id, profile])
    );

    renderFriends();
    renderRequests();
    renderSearchResults();
}

/* ==================================
   FRIENDSHIP ACTIONS
================================== */

async function updateFriendship(
    friendship,
    action,
    button,
    messageElement
) {
    if (action === "remove") {
        const confirmed = window.confirm(
            "Deseja remover esta pessoa dos seus amigos?"
        );

        if (!confirmed) return;
    }

    button.disabled = true;
    messageElement.textContent = "Atualizando...";

    try {
        let result;

        if (action === "accept") {
            result = await friendsClient
                .from("friendships")
                .update({ status: "accepted" })
                .eq("id", friendship.id)
                .eq("recipient_id", currentUserId)
                .eq("status", "pending")
                .select("id");
        } else {
            result = await friendsClient
                .from("friendships")
                .delete()
                .eq("id", friendship.id)
                .select("id");
        }

        if (result.error) throw result.error;

        if (!result.data?.length) {
            throw new Error(
                "A solicitação não foi encontrada ou já foi alterada."
            );
        }

        await loadFriendships();

        messageElement.textContent =
            action === "accept"
                ? "Pedido de amizade aceito!"
                : "Lista de amizades atualizada.";

    } catch (error) {
        console.error("Friendship action error:", error);

        button.disabled = false;
        messageElement.textContent =
            "Não foi possível atualizar a amizade.";
    }
}

/* ==================================
   MY FRIENDS
================================== */

function renderFriends() {
    friendsList.replaceChildren();

    const accepted = friendships.filter(
        (friendship) => friendship.status === "accepted"
    );

    if (accepted.length === 0) {
        addEmptyMessage(
            friendsList,
            "Você ainda não adicionou nenhum amigo."
        );
        return;
    }

    accepted.forEach((friendship) => {
        const profile = profilesById.get(
            getOtherUserId(friendship)
        );

        const { item, actions } = createFriendItem(profile);

        actions.appendChild(
            createActionButton("Remover", (button) => {
                updateFriendship(
                    friendship,
                    "remove",
                    button,
                    friendsFeedback
                );
            })
        );

        friendsList.appendChild(item);
    });
}

/* ==================================
   FRIEND REQUESTS
================================== */

function renderRequests() {
    requestsList.replaceChildren();

    const pending = friendships.filter(
        (friendship) => friendship.status === "pending"
    );

    if (pending.length === 0) {
        addEmptyMessage(
            requestsList,
            "Nenhum pedido de amizade por enquanto."
        );
        return;
    }

    pending.forEach((friendship) => {
        const isIncoming =
            friendship.recipient_id === currentUserId;

        const profile = profilesById.get(
            getOtherUserId(friendship)
        );

        const { item, actions } = createFriendItem(
            profile,
            isIncoming ? "Pedido recebido" : "Pedido enviado"
        );

        if (isIncoming) {
            actions.appendChild(
                createActionButton("Aceitar", (button) => {
                    updateFriendship(
                        friendship,
                        "accept",
                        button,
                        requestsFeedback
                    );
                })
            );

            actions.appendChild(
                createActionButton("Recusar", (button) => {
                    updateFriendship(
                        friendship,
                        "reject",
                        button,
                        requestsFeedback
                    );
                })
            );
        } else {
            actions.appendChild(
                createActionButton("Cancelar", (button) => {
                    updateFriendship(
                        friendship,
                        "cancel",
                        button,
                        requestsFeedback
                    );
                })
            );
        }

        requestsList.appendChild(item);
    });
}

/* ==================================
   SEND FRIEND REQUEST
================================== */

async function sendFriendRequest(profile, button) {
    button.disabled = true;
    button.textContent = "Enviando...";

    try {
        const { error } = await friendsClient
            .from("friendships")
            .insert({
                requester_id: currentUserId,
                recipient_id: profile.id,
                status: "pending"
            });

        if (error) throw error;

        await loadFriendships();

        searchFeedback.textContent =
            `Pedido enviado para @${profile.username}!`;

    } catch (error) {
        console.error("Send request error:", error);

        searchFeedback.textContent =
            error.code === "23505"
                ? "Já existe uma solicitação ou amizade entre vocês."
                : "Não foi possível enviar o pedido.";

        button.disabled = false;
        button.textContent = "Adicionar";
    }
}

/* ==================================
   SEARCH RESULTS
================================== */

function renderSearchResults() {
    searchResults.replaceChildren();

    if (searchedProfiles.length === 0) {
        return;
    }

    searchedProfiles.forEach((profile) => {
        const { item, actions } = createFriendItem(profile);

        const friendship = friendships.find((row) =>
            getOtherUserId(row) === profile.id
        );

        if (!friendship) {
            actions.appendChild(
                createActionButton("Adicionar", (button) => {
                    sendFriendRequest(profile, button);
                })
            );
        } else if (friendship.status === "accepted") {
            actions.appendChild(
                createActionButton("Amigos ✓", null, true)
            );
        } else if (friendship.requester_id === currentUserId) {
            actions.appendChild(
                createActionButton("Pedido enviado", null, true)
            );
        } else {
            actions.appendChild(
                createActionButton("Aceitar", (button) => {
                    updateFriendship(
                        friendship,
                        "accept",
                        button,
                        searchFeedback
                    );
                })
            );
        }

        searchResults.appendChild(item);
    });
}

/* ==================================
   SEARCH USERS
================================== */

searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);

    const version = ++searchVersion;
    const query = searchInput.value.trim().toLowerCase();

    searchedProfiles = [];
    renderSearchResults();

    if (!query) {
        searchFeedback.textContent = "";
        return;
    }

    if (!/^[a-z0-9_]{2,20}$/.test(query)) {
        searchFeedback.textContent =
            "Digite pelo menos 2 caracteres: letras, números ou _.";
        return;
    }

    if (!currentUserId) {
        searchFeedback.textContent = "Carregando sua conta...";
        return;
    }

    searchFeedback.textContent = "Buscando pessoas...";

    searchTimer = setTimeout(async () => {
        try {
            const { data, error } = await friendsClient
                .from("profiles")
                .select("id, display_name, username, avatar_path")
                .ilike("username", `${query}%`)
                .neq("id", currentUserId)
                .limit(10);

            if (error) throw error;

            if (version !== searchVersion) return;

            searchedProfiles = (data || []).filter(
                (profile) =>
                    profile.username?.startsWith(query)
            );

            renderSearchResults();

            searchFeedback.textContent =
                searchedProfiles.length === 0
                    ? "Nenhum usuário encontrado."
                    : "";

        } catch (error) {
            if (version !== searchVersion) return;

            console.error("Search users error:", error);

            searchFeedback.textContent =
                "Não foi possível buscar usuários.";
        }
    }, 350);
});

/* ==================================
   INITIALIZE
================================== */

async function initializeFriends() {
    friendsFeedback.textContent = "Carregando amizades...";

    try {
        if (!friendsClient) {
            throw new Error("Supabase indisponível.");
        }

        const {
            data: { user },
            error
        } = await friendsClient.auth.getUser();

        if (error || !user) {
            window.location.replace("index.html");
            return;
        }

        currentUserId = user.id;

        await loadFriendships();

        friendsFeedback.textContent = "";

    } catch (error) {
        console.error("Initialize friends error:", error);

        friendsFeedback.textContent =
            "Não foi possível carregar suas amizades.";
    }
}

initializeFriends();