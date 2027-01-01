import type { ModuleText } from '../design-text';

const CHANNELS = 'list:email,email,whatsapp,instagram,facebook_messenger,live_chat';

/** A CRM for shops that sell in many countries. What a customer is worth is added up from their orders. */
export const CRM: ModuleText[] = [
  {
    name: 'Regions and team',
    tables: {
      currencies: `
        id SERIAL pk
        code VARCHAR! list:USD,EUR,GBP,PKR,AED,JPY,INR
        name VARCHAR! match:code:USD=US dollar,EUR=Euro,GBP=Pound sterling,PKR=Pakistani rupee,AED=UAE dirham,JPY=Japanese yen,INR=Indian rupee
        usd_rate DECIMAL! match:code:USD=1,EUR=1.08,GBP=1.27,PKR=0.01,AED=0.27,JPY=0.01,INR=0.01`,
      regions: `
        id SERIAL pk
        currency_id INTEGER! ->currencies.id
        name VARCHAR! list:North America,Western Europe,South Asia,Middle East,East Asia,Latin America
        time_zone VARCHAR! list:UTC,Europe/London,Asia/Karachi,Asia/Dubai,America/New_York`,
      stores: `
        id SERIAL pk
        region_id INTEGER! ->regions.id 1..40
        name VARCHAR! fake:location.city
        kind VARCHAR! list:online,flagship,outlet,pop_up
        address VARCHAR; country VARCHAR!
        opened_at TIMESTAMP!`,
      agents: `
        id SERIAL pk
        region_id INTEGER! ->regions.id 1..60
        manager_id INTEGER ->agents.id
        full_name VARCHAR!
        email VARCHAR! unique
        team VARCHAR! list:Support,Support,Sales,Marketing,Returns
        hired_at DATE!`,
    },
  },
  {
    name: 'Customer profiles',
    tables: {
      acquisition_sources: `
        id SERIAL pk
        name VARCHAR! list:Google Ads,Instagram,Organic search,Referral,TikTok,Store visit
        kind VARCHAR! match:name:Google Ads=paid,Instagram=paid,TikTok=paid,Organic search=organic,Referral=organic,Store visit=offline
        cost_per_customer DECIMAL! match:name:Google Ads=32.50,Instagram=24.00,TikTok=18.75,Organic search=0,Referral=10.00,Store visit=5.00`,
      loyalty_tiers: `
        id SERIAL pk
        name VARCHAR! list:Bronze,Silver,Gold,Platinum
        min_points INTEGER! match:name:Bronze=0,Silver=500,Gold=2000,Platinum=5000
        discount_percent INTEGER! match:name:Bronze=0,Silver=5,Gold=10,Platinum=15`,
      customers: `
        id SERIAL pk
        region_id INTEGER! ->regions.id
        acquisition_source_id INTEGER ->acquisition_sources.id
        full_name VARCHAR!
        email VARCHAR! unique
        phone VARCHAR
        preferred_language VARCHAR! list:en,en,de,fr,es,ur,ar
        birth_date DATE
        order_count INTEGER! count:orders
        lifetime_value DECIMAL! sum:orders.total
        average_order_value DECIMAL! avg:orders.total
        created_at TIMESTAMP!`,
      customer_addresses: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id 1..4 cascade
        kind VARCHAR! list:shipping,shipping,billing
        street VARCHAR!; city VARCHAR!; postal_code VARCHAR; country VARCHAR!
        is_default BOOLEAN! =false`,
      channel_identities: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id 0..4 cascade
        channel VARCHAR! ${CHANNELS}
        handle VARCHAR! unique fake:internet.username
        linked_at TIMESTAMP!`,
      consents: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id 0..3 cascade
        channel VARCHAR! list:email,email,sms,whatsapp
        status VARCHAR! list:opted_in,opted_in,opted_in,opted_out
        source VARCHAR! list:checkout,signup_form,preference_page,support
        recorded_at TIMESTAMP!`,
      customer_notes: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id cascade
        agent_id INTEGER ->agents.id within:customer_id
        body TEXT! list:Prefers delivery after 6 pm,Asked about the next sale,Buys gifts every December,Wants an invoice with every order,Moved house in spring
        created_at TIMESTAMP!`,
    },
  },
  {
    name: 'Catalog and stock',
    tables: {
      categories: `
        id SERIAL pk
        parent_id INTEGER ->categories.id
        name VARCHAR! fake:commerce.department
        slug VARCHAR! unique`,
      brands: `
        id SERIAL pk
        name VARCHAR! fake:company.name
        website TEXT
        country VARCHAR`,
      products: `
        id SERIAL pk
        category_id INTEGER! ->categories.id
        brand_id INTEGER ->brands.id
        product_name VARCHAR!
        description TEXT fake:commerce.productDescription
        status VARCHAR! list:active,active,active,draft,discontinued
        created_at TIMESTAMP!`,
      product_variants: `
        id SERIAL pk
        product_id INTEGER! ->products.id 1..8 cascade
        sku VARCHAR! unique
        size VARCHAR list:XS,S,M,L,XL,One size
        color VARCHAR
        price DECIMAL! list:14.90,19.90,29.00,39.00,59.00,79.00,119.00,189.00
        unit_cost DECIMAL! list:4.20,6.50,8.90,11.00,13.40`,
      stock_levels: `
        id SERIAL pk
        variant_id INTEGER! ->product_variants.id cascade
        store_id INTEGER! ->stores.id cascade
        on_hand INTEGER! list:0,4,12,25,60,140
        backordered INTEGER! match:on_hand:0=6,*=0
        updated_at TIMESTAMP!`,
      product_reviews: `
        id SERIAL pk
        order_item_id INTEGER! unique ->order_items.id cascade
        variant_id INTEGER! ->product_variants.id via:order_item_id
        rating INTEGER! list:5,5,5,4,4,3,2,1
        title VARCHAR! match:rating:5=Love it,4=Very good,3=It is fine,2=Not what I expected,1=Would not buy again
        created_at TIMESTAMP!`,
    },
  },
  {
    name: 'Orders and delivery',
    tables: {
      carts: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id cascade
        channel VARCHAR! list:web,web,app,instagram
        status VARCHAR! list:created,abandoned
        created_at TIMESTAMP!
        abandoned_at TIMESTAMP`,
      cart_items: `
        id SERIAL pk
        cart_id INTEGER! ->carts.id 1..6 cascade
        variant_id INTEGER! ->product_variants.id
        quantity INTEGER! =1
        unit_price DECIMAL!`,
      discount_codes: `
        id SERIAL pk
        campaign_id INTEGER ->campaigns.id
        code VARCHAR! list:WELCOME10,EID15,SUMMER20,VIP25,FREESHIP
        percent_off INTEGER! match:code:WELCOME10=10,EID15=15,SUMMER20=20,VIP25=25,FREESHIP=0
        created_at TIMESTAMP!
        expires_at TIMESTAMP`,
      orders: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id
        store_id INTEGER! ->stores.id within:customer_id
        shipping_address_id INTEGER! ->customer_addresses.id within:customer_id
        billing_address_id INTEGER! ->customer_addresses.id within:customer_id
        discount_code_id INTEGER ->discount_codes.id
        order_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! list:pending,paid,packed,shipped,delivered,returned
        subtotal DECIMAL!; discount DECIMAL!; tax DECIMAL!; shipping DECIMAL!; total DECIMAL!
        placed_at TIMESTAMP!
        packed_at TIMESTAMP
        shipped_at TIMESTAMP
        delivered_at TIMESTAMP`,
      order_items: `
        id SERIAL pk
        order_id INTEGER! ->orders.id 1..8 cascade
        variant_id INTEGER! ->product_variants.id
        quantity INTEGER! =1
        unit_price DECIMAL!
        line_total DECIMAL!`,
      payments: `
        id SERIAL pk
        order_id INTEGER! ->orders.id 1..2 cascade
        gateway VARCHAR! list:stripe,stripe,paypal,jazzcash,cash_on_delivery
        gateway_reference VARCHAR! unique fake:string.nanoid
        amount DECIMAL!
        paid_at TIMESTAMP!`,
      carriers: `
        id SERIAL pk
        name VARCHAR! list:DHL,UPS,FedEx,TCS,Leopards,Aramex
        tracking_url TEXT`,
      shipments: `
        id SERIAL pk
        order_id INTEGER! ->orders.id 0..2 cascade
        carrier_id INTEGER! ->carriers.id
        tracking_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! list:created,shipped,delivered
        created_at TIMESTAMP!
        shipped_at TIMESTAMP
        delivered_at TIMESTAMP`,
      shipment_events: `
        id SERIAL pk
        shipment_id INTEGER! ->shipments.id 1..8 cascade
        event VARCHAR! list:picked_up,in_transit,customs_cleared,out_for_delivery,delivery_attempted
        city VARCHAR
        recorded_at TIMESTAMP!`,
    },
  },
  {
    name: 'Segments and campaigns',
    tables: {
      segments: `
        id SERIAL pk
        name VARCHAR! list:VIP high spenders,First-time buyers,Lapsed 90 days,Category fans,Discount hunters
        rule_json JSON!
        is_dynamic BOOLEAN! =true
        member_count INTEGER! count:segment_members
        created_at TIMESTAMP!`,
      segment_members: `
        segment_id INTEGER pk ->segments.id cascade
        customer_id INTEGER pk ->customers.id cascade
        added_at TIMESTAMP!`,
      message_templates: `
        id SERIAL pk
        channel VARCHAR! list:email,email,sms,whatsapp
        name VARCHAR! list:Welcome,Cart reminder,Back in stock,Thank you,Review request,Win back
        subject VARCHAR match:name:Welcome=Nice to meet you,Cart reminder=You left something behind,Back in stock=It is back,Thank you=Thank you for your order,Review request=How do you like it?,Win back=We miss you
        language VARCHAR! list:en,en,de,fr,ur
        created_at TIMESTAMP!`,
      campaigns: `
        id SERIAL pk
        segment_id INTEGER ->segments.id
        template_id INTEGER! ->message_templates.id
        owner_id INTEGER ->agents.id
        name VARCHAR! list:Summer sale,Eid collection,Black Friday,New arrivals,Spring refresh
        budget DECIMAL! list:500,1500,4000,10000
        status VARCHAR! list:created,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
      campaign_messages: `
        id SERIAL pk
        campaign_id INTEGER! ->campaigns.id cascade
        customer_id INTEGER! ->customers.id cascade
        status VARCHAR! list:sent,delivered,opened,clicked,bounced
        cost DECIMAL! list:0.01,0.02,0.05
        sent_at TIMESTAMP!`,
      campaign_conversions: `
        id SERIAL pk
        order_id INTEGER! unique ->orders.id cascade
        customer_id INTEGER! ->customers.id via:order_id
        message_id INTEGER ->campaign_messages.id within:order_id
        recorded_at TIMESTAMP!`,
      automations: `
        id SERIAL pk
        name VARCHAR! list:Abandoned cart,Post-purchase thanks,Review request,Restock alert,Win back
        trigger_event VARCHAR! match:name:Abandoned cart=cart.abandoned,Post-purchase thanks=order.delivered,Review request=order.delivered,Restock alert=stock.updated,Win back=customer.inactive
        is_active BOOLEAN! =true
        created_at TIMESTAMP!`,
      automation_steps: `
        id SERIAL pk
        automation_id INTEGER! ->automations.id 1..6 cascade
        template_id INTEGER ->message_templates.id
        position INTEGER! list:1,2,3,4
        wait_hours INTEGER! list:0,1,24,72,168`,
      automation_runs: `
        id SERIAL pk
        automation_id INTEGER! ->automations.id cascade
        customer_id INTEGER! ->customers.id cascade
        status VARCHAR! list:started,completed
        started_at TIMESTAMP!
        completed_at TIMESTAMP`,
    },
  },
  {
    name: 'Loyalty and rewards',
    tables: {
      loyalty_accounts: `
        id SERIAL pk
        customer_id INTEGER! unique ->customers.id cascade
        tier_id INTEGER! ->loyalty_tiers.id
        points_balance INTEGER! sum:loyalty_transactions.points
        joined_at TIMESTAMP!`,
      loyalty_transactions: `
        id SERIAL pk
        account_id INTEGER! ->loyalty_accounts.id 2..100 cascade
        order_id INTEGER ->orders.id within:account_id
        points INTEGER! list:50,80,120,150,200,300,-20,-40
        reason VARCHAR! match:points:50=review,-20=reward,-40=reward,*=purchase
        recorded_at TIMESTAMP!`,
      referrals: `
        id SERIAL pk
        referrer_id INTEGER! ->customers.id
        referred_id INTEGER! unique ->customers.id
        code VARCHAR! unique fake:string.nanoid
        created_at TIMESTAMP!
        approved_at TIMESTAMP`,
      store_credits: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id cascade
        amount DECIMAL! list:5.00,10.00,15.00,25.00,50.00
        reason VARCHAR! list:refund,referral,apology,gift_card
        issued_at TIMESTAMP!
        expires_at TIMESTAMP`,
    },
  },
  {
    name: 'Support and returns',
    tables: {
      sla_policies: `
        id SERIAL pk
        name VARCHAR! list:Standard,Priority,VIP
        first_reply_minutes INTEGER! match:name:Standard=480,Priority=120,VIP=30
        resolve_hours INTEGER! match:name:Standard=72,Priority=24,VIP=8`,
      conversations: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id cascade
        agent_id INTEGER ->agents.id within:customer_id
        order_id INTEGER ->orders.id within:customer_id
        channel VARCHAR! ${CHANNELS}
        status VARCHAR! list:opened,resolved
        opened_at TIMESTAMP!
        resolved_at TIMESTAMP`,
      messages: `
        id SERIAL pk
        conversation_id INTEGER! ->conversations.id 1..30 cascade
        sender VARCHAR! list:customer,customer,agent,agent,bot
        body TEXT! list:Where is my order?,It should arrive tomorrow,The size does not fit,I have sent you a return label,Thank you!,Can I change the address?,Let me check that for you
        sent_at TIMESTAMP!
        read_at TIMESTAMP`,
      tickets: `
        id SERIAL pk
        conversation_id INTEGER! ->conversations.id 0..2
        customer_id INTEGER! ->customers.id via:conversation_id
        assigned_agent_id INTEGER ->agents.id within:customer_id
        sla_policy_id INTEGER! ->sla_policies.id
        subject VARCHAR! list:Late delivery,Damaged item,Refund not received,Wrong size,Cannot pay,Change of address
        priority VARCHAR! list:low,normal,normal,high,urgent
        status VARCHAR! list:opened,resolved,closed
        opened_at TIMESTAMP!
        resolved_at TIMESTAMP
        closed_at TIMESTAMP`,
      ticket_events: `
        id SERIAL pk
        ticket_id INTEGER! ->tickets.id 1..12 cascade
        agent_id INTEGER ->agents.id
        event VARCHAR! list:assigned,priority_changed,note_added,customer_replied,sla_warning
        recorded_at TIMESTAMP!`,
      return_requests: `
        id SERIAL pk
        order_id INTEGER! ->orders.id 0..2
        customer_id INTEGER! ->customers.id via:order_id
        ticket_id INTEGER ->tickets.id within:order_id
        rma_number VARCHAR! unique fake:finance.accountNumber
        resolution VARCHAR! list:refund,refund,exchange,store_credit
        status VARCHAR! list:requested,approved,processed,closed
        requested_at TIMESTAMP!
        approved_at TIMESTAMP
        processed_at TIMESTAMP
        closed_at TIMESTAMP`,
      return_items: `
        id SERIAL pk
        return_request_id INTEGER! ->return_requests.id 1..4 cascade
        order_item_id INTEGER! ->order_items.id within:return_request_id
        quantity INTEGER! list:1
        reason VARCHAR! list:too_small,too_large,damaged,wrong_item,changed_mind`,
      refunds: `
        id SERIAL pk
        return_request_id INTEGER! unique ->return_requests.id cascade
        payment_id INTEGER ->payments.id within:return_request_id
        refund_amount DECIMAL! list:14.90,29.00,39.00,59.00
        status VARCHAR! list:created,processed
        created_at TIMESTAMP!
        processed_at TIMESTAMP`,
    },
  },
  {
    name: 'Analytics and integrations',
    tables: {
      integrations: `
        id SERIAL pk
        store_id INTEGER! ->stores.id cascade
        provider VARCHAR! list:shopify,woocommerce,custom,stripe,paypal,tcs,dhl
        kind VARCHAR! match:provider:shopify=storefront,woocommerce=storefront,custom=storefront,stripe=payments,paypal=payments,tcs=courier,dhl=courier
        is_active BOOLEAN! =true
        created_at TIMESTAMP!
        last_synced_at TIMESTAMP`,
      webhook_events: `
        id SERIAL pk
        integration_id INTEGER! ->integrations.id cascade
        event_type VARCHAR! list:order.created,order.updated,payment.captured,shipment.updated,stock.updated
        payload_json JSON!
        response_status INTEGER! list:200,200,200,200,422,500
        attempts INTEGER! match:response_status:200=1,422=3,500=5
        created_at TIMESTAMP!
        processed_at TIMESTAMP`,
      sync_runs: `
        id SERIAL pk
        integration_id INTEGER! ->integrations.id cascade
        records_synced INTEGER! list:0,12,85,240,1200
        status VARCHAR! list:started,completed
        started_at TIMESTAMP!
        completed_at TIMESTAMP`,
      cohorts: `
        id SERIAL pk
        region_id INTEGER! ->regions.id
        cohort_month DATE!
        customer_total INTEGER! list:120,340,560,910`,
      cohort_retention: `
        id SERIAL pk
        cohort_id INTEGER! ->cohorts.id 1..12 cascade
        months_after INTEGER! list:1,2,3,6,12
        retained_percent DECIMAL! match:months_after:1=62.5,2=48.0,3=41.5,6=30.0,12=22.5`,
    },
  },
];
