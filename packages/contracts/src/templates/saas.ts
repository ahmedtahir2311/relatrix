import type { ModuleText } from '../design-text';

/** A SaaS with many tenants. Every row that belongs to one says so, and agrees with its parent about which. */
export const SAAS: ModuleText[] = [
  {
    name: 'Tenants and organization',
    tables: {
      tenants: `
        id UUID pk
        name VARCHAR! fake:company.name
        slug VARCHAR! unique
        status VARCHAR! =trial list:active,active,active,active,trial,suspended
        region VARCHAR! list:us-east,us-west,eu-central,eu-west,ap-south
        settings_json JSON
        created_at TIMESTAMP!`,
      tenant_domains: `
        id UUID pk
        tenant_id UUID! ->tenants.id 0..3 cascade
        custom_domain VARCHAR! unique fake:internet.domainName
        is_verified BOOLEAN! =false
        ssl_status VARCHAR! list:issued,issued,issued,pending,failed
        created_at TIMESTAMP!
        verified_at TIMESTAMP`,
      teams: `
        id UUID pk
        tenant_id UUID! ->tenants.id 1..10 cascade
        parent_team_id UUID ->teams.id
        name VARCHAR! list:Engineering,Product,Design,Sales,Support,Finance,Operations,Marketing
        created_at TIMESTAMP!`,
    },
  },
  {
    name: 'Identity and sign-in',
    tables: {
      users: `
        id UUID pk
        email VARCHAR! unique
        password_hash VARCHAR fake:string.nanoid
        full_name VARCHAR!
        avatar_url TEXT
        locale VARCHAR! =en list:en,en,en,de,fr,es,pt-BR,ja
        is_super_admin BOOLEAN! =false
        created_at TIMESTAMP!
        email_verified_at TIMESTAMP`,
      auth_accounts: `
        id UUID pk
        user_id UUID! ->users.id 0..3 cascade
        provider VARCHAR! list:google,google,github,saml,microsoft
        provider_account_id VARCHAR! unique fake:string.nanoid
        access_token TEXT; refresh_token TEXT
        created_at TIMESTAMP!
        expires_at TIMESTAMP`,
      sessions: `
        id UUID pk
        user_id UUID! ->users.id cascade
        token_hash VARCHAR! unique
        ip_address VARCHAR fake:internet.ip
        user_agent TEXT fake:internet.userAgent
        created_at TIMESTAMP!
        expires_at TIMESTAMP!`,
      mfa_methods: `
        id UUID pk
        user_id UUID! ->users.id 0..2 cascade
        kind VARCHAR! list:totp,totp,passkey,sms
        secret_hash VARCHAR! fake:string.nanoid
        created_at TIMESTAMP!
        last_used_at TIMESTAMP`,
    },
  },
  {
    name: 'Members and permissions',
    tables: {
      roles: `
        id UUID pk
        tenant_id UUID ->tenants.id 1..8 cascade
        name VARCHAR! list:Owner,Admin,Member,Member,Billing manager,Viewer,Developer
        description TEXT fake:company.catchPhrase
        created_at TIMESTAMP!`,
      permissions: `
        id SERIAL pk
        key VARCHAR! list:inventory:read,inventory:write,billing:read,billing:manage,members:invite,members:remove,roles:manage,api_keys:create,webhooks:manage,reports:export,audit:read,settings:write
        module VARCHAR! match:key:inventory:read=inventory,inventory:write=inventory,billing:read=billing,billing:manage=billing,members:invite=members,members:remove=members,roles:manage=members,api_keys:create=developers,webhooks:manage=developers,reports:export=reports,audit:read=security,settings:write=settings
        description TEXT fake:company.catchPhrase`,
      role_permissions: `
        role_id UUID pk ->roles.id cascade
        permission_id INTEGER pk ->permissions.id cascade
        granted_at TIMESTAMP!`,
      tenant_members: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade via:role_id
        user_id UUID! ->users.id 1..6 cascade
        role_id UUID! ->roles.id
        invited_by_id UUID ->users.id
        status VARCHAR! list:active,active,active,active,invited,deactivated
        joined_at TIMESTAMP!`,
      team_members: `
        id UUID pk
        team_id UUID! ->teams.id cascade within:member_id
        member_id UUID! ->tenant_members.id cascade
        is_lead BOOLEAN! =false
        added_at TIMESTAMP!`,
      tenant_invitations: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade via:role_id
        role_id UUID! ->roles.id
        invited_by_id UUID ->tenant_members.id within:role_id
        email VARCHAR!
        token VARCHAR! unique
        sent_at TIMESTAMP!
        accepted_at TIMESTAMP
        expires_at TIMESTAMP!`,
      api_keys: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade via:created_by_id
        created_by_id UUID! ->tenant_members.id
        name VARCHAR! list:Production,Staging,CI pipeline,Zapier,Data export,Mobile app
        key_prefix VARCHAR! list:sk_live,sk_live,sk_test
        key_hash VARCHAR! unique fake:string.nanoid
        scopes VARCHAR! list:read,read write,read write admin
        created_at TIMESTAMP!
        last_used_at TIMESTAMP
        expires_at TIMESTAMP`,
    },
  },
  {
    name: 'Subscriptions and billing',
    tables: {
      plans: `
        id SERIAL pk
        name VARCHAR! list:Free,Starter,Pro,Business,Enterprise
        stripe_price_id VARCHAR! unique fake:string.nanoid
        billing_interval VARCHAR! list:month,month,year
        price_cents INTEGER! match:name:Free=0,Starter=1900,Pro=4900,Business=14900,Enterprise=49900
        currency VARCHAR! =USD list:USD
        limits_json JSON
        is_public BOOLEAN! =true`,
      coupons: `
        id SERIAL pk
        code VARCHAR! list:WELCOME10,SPRING20,PARTNER15,ANNUAL25,COMEBACK30
        percent_off INTEGER! match:code:WELCOME10=10,SPRING20=20,PARTNER15=15,ANNUAL25=25,COMEBACK30=30
        created_at TIMESTAMP!
        expires_at TIMESTAMP`,
      payment_methods: `
        id UUID pk
        tenant_id UUID! ->tenants.id 1..3 cascade
        kind VARCHAR! list:card,card,card,sepa_debit,us_bank_account
        brand VARCHAR list:visa,visa,mastercard,amex
        last_four VARCHAR! list:4242,1881,5556,0005,9424,3222
        is_default BOOLEAN! =true
        created_at TIMESTAMP!`,
      subscriptions: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade via:payment_method_id
        plan_id INTEGER! ->plans.id
        payment_method_id UUID! ->payment_methods.id
        coupon_id INTEGER ->coupons.id
        stripe_subscription_id VARCHAR! unique fake:string.nanoid
        status VARCHAR! list:trialing,active,active,active,past_due,cancelled
        seats INTEGER!
        started_at TIMESTAMP!
        current_period_end TIMESTAMP! fake:date.future
        cancelled_at TIMESTAMP`,
      subscription_items: `
        id UUID pk
        subscription_id UUID! ->subscriptions.id 1..4 cascade
        kind VARCHAR! list:Seats,Extra storage,API calls,Priority support
        quantity INTEGER! =1
        unit_price DECIMAL! list:5.00,9.00,12.00,19.00,49.00`,
      invoices: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade via:subscription_id
        subscription_id UUID! ->subscriptions.id 1..24
        invoice_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! match:amount_paid:0=open,*=paid
        currency VARCHAR! =USD list:USD
        subtotal DECIMAL!; tax DECIMAL!; total DECIMAL!
        amount_paid DECIMAL! sum:payments.amount
        invoice_pdf_url TEXT
        issued_at TIMESTAMP!
        due_date DATE!`,
      invoice_lines: `
        id UUID pk
        invoice_id UUID! ->invoices.id 1..6 cascade
        subscription_item_id UUID ->subscription_items.id within:invoice_id
        description VARCHAR! list:Seats,Extra storage,API calls,Priority support,Proration
        quantity INTEGER! =1
        unit_price DECIMAL! list:5.00,9.00,12.00,19.00,49.00
        line_total DECIMAL!`,
      payments: `
        id UUID pk
        invoice_id UUID! ->invoices.id 0..2 cascade
        payment_method_id UUID ->payment_methods.id within:invoice_id
        amount DECIMAL!
        stripe_charge_id VARCHAR! unique fake:string.nanoid
        paid_at TIMESTAMP!`,
      usage_records: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade via:subscription_id
        subscription_id UUID! ->subscriptions.id cascade
        metric_name VARCHAR! list:api_calls,orders,storage_gb,emails_sent,active_users
        quantity INTEGER! fake:number.int
        recorded_at TIMESTAMP!`,
    },
  },
  {
    name: 'Features and entitlements',
    tables: {
      features: `
        id SERIAL pk
        key VARCHAR! list:multi_warehouse,custom_webhooks,sso,audit_export,api_access,white_label,advanced_reports,priority_support
        description TEXT! fake:company.catchPhrase
        value_type VARCHAR! list:boolean,boolean,limit
        created_at TIMESTAMP!`,
      plan_features: `
        plan_id INTEGER pk ->plans.id cascade
        feature_id INTEGER pk ->features.id cascade
        is_enabled BOOLEAN! =true
        value_limit INTEGER list:1,5,10,50,100,1000`,
      tenant_feature_overrides: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade
        feature_id INTEGER! ->features.id cascade
        approved_by_id UUID ->users.id
        override_value VARCHAR! list:true,true,false,25,500
        reason VARCHAR list:Enterprise deal,Beta tester,Support gesture,Trial extension
        created_at TIMESTAMP!
        expires_at TIMESTAMP`,
    },
  },
  {
    name: 'Audit, webhooks and notifications',
    tables: {
      audit_logs: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade
        actor_member_id UUID ->tenant_members.id within:tenant_id
        action VARCHAR! list:user.role_updated,member.invited,member.removed,plan.changed,api_key.created,webhook.updated,settings.saved
        resource_type VARCHAR! match:action:user.role_updated=role,member.invited=invitation,member.removed=member,plan.changed=subscription,api_key.created=api_key,webhook.updated=webhook,settings.saved=tenant
        resource_id UUID!
        metadata_json JSON
        ip_address VARCHAR fake:internet.ip
        created_at TIMESTAMP!`,
      webhook_endpoints: `
        id UUID pk
        tenant_id UUID! ->tenants.id 0..5 cascade
        url TEXT!
        secret_key VARCHAR! fake:string.nanoid
        subscribed_events VARCHAR! list:invoice.paid,member.joined,invoice.paid member.joined,subscription.updated
        is_active BOOLEAN! =true
        created_at TIMESTAMP!`,
      webhook_deliveries: `
        id UUID pk
        endpoint_id UUID! ->webhook_endpoints.id cascade
        event_type VARCHAR! list:invoice.paid,member.joined,subscription.updated
        payload_json JSON!
        response_status INTEGER! list:200,200,200,200,204,404,500
        attempt_count INTEGER! match:response_status:200=1,204=1,404=3,500=5
        created_at TIMESTAMP!
        delivered_at TIMESTAMP`,
      notifications: `
        id UUID pk
        tenant_id UUID! ->tenants.id cascade via:member_id
        member_id UUID! ->tenant_members.id cascade
        type VARCHAR! list:invoice,mention,security,invitation
        title VARCHAR! match:type:invoice=Your invoice is ready,mention=Someone mentioned you,security=New sign-in to your account,invitation=You have a new invitation
        body TEXT fake:company.catchPhrase
        created_at TIMESTAMP!
        read_at TIMESTAMP`,
    },
  },
];
