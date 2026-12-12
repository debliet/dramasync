/* ==================================
   NOTIFICATIONS
================================== */

const notificationsClient = window.supabaseClient;

const notificationsList =
    document.querySelector("#notifications-list");

const notificationsFeedback =
    document.querySelector("#notifications-feedback");

/* ==================================
   RENDER NOTIFICATION
================================== */

function createNotification(notification, profile) {
    const item = document.createElement("li");

    const link = document.createElement("a");
    link.className = "notification-card";

    const isUnread = !notification.read_at;

    if (isUnread) {
        link.classList.add("is-unread");
    }

    link.href = notification.type === "friend_request"
        ? "friends.html#requests"
        : "friends.html";

    const displayName =
        profile?.display_name ||
        profile?.username ||
        "Usuário";

    // Avatar
    const avatar = document.createElement("span");
    avatar.className = "notification-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent =
        displayName.charAt(0).toUpperCase();

    if (profile?.avatar_path) {
        const { data } = notificationsClient.storage
            .from("avatars")
            .getPublicUrl(profile.avatar_path);

        const image = document.createElement("img");
        image.alt = "";

        image.addEventListener("load", () => {
            avatar.replaceChildren(image);
        });

        image.src = data.publicUrl;
    }

    // Message
    const content = document.createElement("div");
    content.className = "notification-content";

    const message = document.createElement("p");
    const name = document.createElement("strong");
    name.textContent = displayName;

    let description = "";

    switch (notification.type) {
        case "friend_request":
            description = " enviou uma solicitação de amizade.";
            break;

        case "friend_accepted":
            description = " aceitou sua solicitação de amizade.";
            break;

        case "comment_like":
            description = " curtiu seu comentário.";
            break;

        case "comment_reply":
            description = " respondeu ao seu comentário.";
            break;

        default:
            description = " enviou uma notificação.";
    }

    message.append(
        name,
        document.createTextNode(description)
    );

    content.appendChild(message);

    // Unread indicator
    if (isUnread) {
        const indicator = document.createElement("span");
        indicator.className = "notification-unread-dot";
        indicator.setAttribute("aria-hidden", "true");

        link.append(avatar, content, indicator);
        link.setAttribute(
            "aria-label",
            `Não lida: ${displayName}${description}`
        );
    } else {
        link.append(avatar, content);
    }

    // Mark only this notification as read
    link.addEventListener("click", async (event) => {
        if (!isUnread) return;

        event.preventDefault();

        const { error } = await notificationsClient
            .from("notifications")
            .update({
                read_at: new Date().toISOString()
            })
            .eq("id", notification.id);

        if (error) {
            console.error(
                "Error marking notification as read:",
                error
            );
        }

        // Navigate even if updating read status fails
        window.location.href = link.href;
    });

    item.appendChild(link);
    return item;
}

/* ==================================
   LOAD NOTIFICATIONS
================================== */

async function loadNotifications() {
    notificationsList.replaceChildren();
    notificationsFeedback.textContent =
        "Carregando notificações...";

    try {
        if (!notificationsClient) {
            throw new Error("Supabase indisponível.");
        }

        const {
            data: { user },
            error: authError
        } = await notificationsClient.auth.getUser();

        if (authError || !user) {
            window.location.replace("index.html");
            return;
        }

        // Fetch notification history
        const {
            data: notifications,
            error: notificationsError
        } = await notificationsClient
            .from("notifications")
            .select(
                "id, actor_id, type, created_at, read_at"
            )
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(100);

        if (notificationsError) {
            throw notificationsError;
        }

        if (!notifications?.length) {
            notificationsFeedback.textContent =
                "Você ainda não tem notificações.";
            return;
        }

        // Find profiles for notification actors
        const actorIds = [
            ...new Set(
                notifications.map(
                    (notification) => notification.actor_id
                )
            )
        ];

        const {
            data: profiles,
            error: profilesError
        } = await notificationsClient
            .from("profiles")
            .select(
                "id, display_name, username, avatar_path"
            )
            .in("id", actorIds);

        if (profilesError) {
            throw profilesError;
        }

        const profilesById = new Map(
            (profiles || []).map((profile) => [
                profile.id,
                profile
            ])
        );

        notifications.forEach((notification) => {
            const profile = profilesById.get(
                notification.actor_id
            );

            notificationsList.appendChild(
                createNotification(notification, profile)
            );
        });

        notificationsFeedback.textContent = "";

    } catch (error) {
        console.error("Notifications error:", error);

        notificationsFeedback.textContent =
            "Não foi possível carregar as notificações.";
    }
}

/* ==================================
   INITIALIZE
================================== */

loadNotifications();