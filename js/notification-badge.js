/* ==================================
   NOTIFICATION BADGE
================================== */

const badgeClient = window.supabaseClient;

async function updateNotificationBadge() {
    const buttons = document.querySelectorAll(
        ".notification-button"
    );

    if (!buttons.length || !badgeClient) return;

    try {
        const {
            data: { user },
            error: authError
        } = await badgeClient.auth.getUser();

        if (authError || !user) return;

        const { count, error } = await badgeClient
            .from("notifications")
            .select("id", {
                count: "exact",
                head: true
            })
            .eq("user_id", user.id)
            .is("read_at", null);

        if (error) throw error;

        buttons.forEach((button) => {
            button.classList.toggle(
                "has-unread",
                (count || 0) > 0
            );
        });

    } catch (error) {
        console.error("Notification badge error:", error);
    }
}

// Check on initial page load
updateNotificationBadge();

// Refresh when returning to the browser tab
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        updateNotificationBadge();
    }
});

// Refresh when navigating back to the page
window.addEventListener("pageshow", () => {
    updateNotificationBadge();
});