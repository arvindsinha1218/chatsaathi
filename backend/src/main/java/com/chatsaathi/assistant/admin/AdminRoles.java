package com.chatsaathi.assistant.admin;

public final class AdminRoles {
    public static final String SUPER_ADMIN = "SUPER_ADMIN";
    public static final String PLATFORM_KIND = "PLATFORM";
    public static final String CUSTOMER_KIND = "CUSTOMER";

    private AdminRoles() {}

    /**
     * Admin API requests run in database "system context" (no tenant bound), so row-level security
     * lets them see every business. Everything else is bound to the caller's own tenant as usual.
     */
    public static boolean bindsTenant(String role, String servletPath) {
        boolean adminPath = servletPath != null && (servletPath.equals("/admin") || servletPath.startsWith("/admin/"));
        return !(SUPER_ADMIN.equals(role) && adminPath);
    }
}
