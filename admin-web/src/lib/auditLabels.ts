const LABELS: Record<string, string> = {
  TENANT_REGISTERED: 'Business signed up',
  BUSINESS_DELETED_SELF: 'Business deleted its account',
  USER_DELETED_SELF: 'User deleted their login',
  AI_REPLY_REPORTED: 'AI reply reported',
  ADMIN_AI_REPORT_REVIEWED: 'Admin reviewed an AI report',
  REFERRAL_SIGNED_UP: 'Referred business signed up',
  REFERRAL_REWARDED: 'Referral reward earned',
  REFERRAL_LIMIT_REACHED: 'Referral (reward limit reached)',
  USER_LOGIN: 'Signed in',
  PASSWORD_CHANGED: 'Changed password',
  WHATSAPP_CONNECTED: 'Connected a WhatsApp number',
  WHATSAPP_DISCONNECTED: 'Disconnected a WhatsApp number',
  KNOWLEDGE_DELETED: 'Deleted a knowledge source',
  LEADS_EXPORTED: 'Exported leads',
  CONTACT_EXPORTED: 'Exported a customer’s data',
  CONTACT_ERASED: 'Erased a customer’s data',
  ADMIN_CREATED: 'Platform admin created',
  ADMIN_TENANT_SUSPENDED: 'Admin suspended the business',
  ADMIN_TENANT_ACTIVE: 'Admin reactivated the business',
  ADMIN_USER_SUSPENDED: 'Admin suspended a user',
  ADMIN_USER_ACTIVE: 'Admin reactivated a user',
  ADMIN_PASSWORD_RESET: 'Admin reset a password',
  ADMIN_SUBSCRIPTION_CHANGED: 'Admin changed the plan',
};

export const auditLabel = (action: string) => LABELS[action] ?? action.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export const isAdminAction = (action: string) => action.startsWith('ADMIN_') || /via=admin/.test(action);
