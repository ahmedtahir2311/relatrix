import type { ModuleText } from '../design-text';

/**
 * An ERP. Journal lines name the account they debit and the one they credit,
 * so the books always balance.
 */
export const ERP: ModuleText[] = [
  {
    name: 'Organization',
    tables: {
      currencies: `
        id SERIAL pk
        code VARCHAR! list:USD,EUR,GBP,PKR,AED,JPY
        name VARCHAR! match:code:USD=US dollar,EUR=Euro,GBP=Pound sterling,PKR=Pakistani rupee,AED=UAE dirham,JPY=Japanese yen
        exchange_rate DECIMAL! match:code:USD=1,EUR=1.08,GBP=1.27,PKR=0.01,AED=0.27,JPY=0.01`,
      companies: `
        id SERIAL pk
        currency_id INTEGER! ->currencies.id
        company_name VARCHAR!
        tax_number VARCHAR! unique fake:finance.accountNumber
        country VARCHAR!
        created_at TIMESTAMP!`,
      branches: `
        id SERIAL pk
        company_id INTEGER! ->companies.id 1..20 cascade
        name VARCHAR! fake:location.city
        address VARCHAR; city VARCHAR!; country VARCHAR!
        opened_at TIMESTAMP!`,
      departments: `
        id SERIAL pk
        branch_id INTEGER! ->branches.id 1..12
        parent_id INTEGER ->departments.id
        name VARCHAR! list:Finance,People,Procurement,Sales,Operations,Engineering,Production,Quality,IT
        created_at TIMESTAMP!`,
      cost_centers: `
        id SERIAL pk
        department_id INTEGER! ->departments.id 1..3
        code VARCHAR! unique fake:finance.accountNumber
        name VARCHAR! list:Salaries,Travel,Equipment,Materials,Software,Training
        is_active BOOLEAN! =true`,
    },
  },
  {
    name: 'Financial management',
    tables: {
      gl_accounts: `
        id SERIAL pk
        company_id INTEGER! ->companies.id 2..200
        parent_id INTEGER ->gl_accounts.id
        code VARCHAR! unique fake:finance.accountNumber
        name VARCHAR! list:Cash,Accounts receivable,Inventory,Equipment,Accounts payable,Loans,Share capital,Sales,Services,Cost of goods sold,Salaries,Rent,Depreciation
        account_type VARCHAR! match:name:Cash=asset,Accounts receivable=asset,Inventory=asset,Equipment=asset,Accounts payable=liability,Loans=liability,Share capital=equity,Sales=income,Services=income,*=expense
        is_active BOOLEAN! =true`,
      fiscal_periods: `
        id SERIAL pk
        company_id INTEGER! ->companies.id 1..36
        name VARCHAR! list:January,February,March,April,May,June,July,August,September,October,November,December
        status VARCHAR! list:started,closed
        started_on DATE!
        closed_at TIMESTAMP`,
      tax_rates: `
        id SERIAL pk
        company_id INTEGER! ->companies.id
        name VARCHAR! list:Standard,Reduced,Zero rated,Export
        rate_percent DECIMAL! match:name:Standard=10,Reduced=5,Zero rated=0,Export=0`,
      journal_entries: `
        id SERIAL pk
        fiscal_period_id INTEGER! ->fiscal_periods.id
        posted_by_id INTEGER ->employees.id
        entry_number VARCHAR! unique fake:finance.accountNumber
        source VARCHAR! list:sales,purchasing,payroll,stock,manual
        total DECIMAL!
        created_at TIMESTAMP!
        approved_at TIMESTAMP`,
      journal_lines: `
        id SERIAL pk
        journal_entry_id INTEGER! ->journal_entries.id 1..8 cascade
        debit_account_id INTEGER! ->gl_accounts.id
        credit_account_id INTEGER! ->gl_accounts.id within:debit_account_id
        cost_center_id INTEGER ->cost_centers.id
        amount DECIMAL! list:120.00,250.00,480.50,999.00,1500.00,3200.75,8000.00`,
      bank_accounts: `
        id SERIAL pk
        company_id INTEGER! ->companies.id 1..6
        currency_id INTEGER! ->currencies.id via:company_id
        gl_account_id INTEGER ->gl_accounts.id within:company_id
        iban VARCHAR! unique fake:finance.iban
        bic VARCHAR fake:finance.bic
        created_at TIMESTAMP!`,
      bank_statement_lines: `
        id SERIAL pk
        bank_account_id INTEGER! ->bank_accounts.id cascade
        journal_entry_id INTEGER ->journal_entries.id
        direction VARCHAR! list:in,in,out
        amount DECIMAL! list:75.00,310.20,999.00,2400.00,12500.00
        booked_at TIMESTAMP!`,
      customer_invoices: `
        id SERIAL pk
        sales_order_id INTEGER! ->sales_orders.id 0..3
        customer_id INTEGER! ->customers.id via:sales_order_id
        invoice_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! match:amount_paid:0=open,*=paid
        subtotal DECIMAL!; tax DECIMAL!; total DECIMAL!
        amount_paid DECIMAL! sum:customer_payments.amount
        issued_at TIMESTAMP!
        due_date DATE!`,
      customer_invoice_lines: `
        id SERIAL pk
        invoice_id INTEGER! ->customer_invoices.id 1..10 cascade
        sales_order_line_id INTEGER! ->sales_order_lines.id within:invoice_id
        product_id INTEGER! ->products.id via:sales_order_line_id
        quantity INTEGER! =1
        unit_price DECIMAL!
        line_total DECIMAL!`,
      customer_payments: `
        id SERIAL pk
        invoice_id INTEGER! ->customer_invoices.id 0..2 cascade
        bank_account_id INTEGER! ->bank_accounts.id
        method VARCHAR! list:bank_transfer,bank_transfer,card,cheque
        amount DECIMAL!
        paid_at TIMESTAMP!`,
      vendor_bills: `
        id SERIAL pk
        purchase_order_id INTEGER! ->purchase_orders.id 0..3
        vendor_id INTEGER! ->vendors.id via:purchase_order_id
        bill_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! match:amount_paid:0=open,*=paid
        subtotal DECIMAL!; tax DECIMAL!; total DECIMAL!
        amount_paid DECIMAL! sum:vendor_payments.amount
        issued_at TIMESTAMP!
        due_date DATE!`,
      vendor_bill_lines: `
        id SERIAL pk
        vendor_bill_id INTEGER! ->vendor_bills.id 1..10 cascade
        vendor_product_id INTEGER! ->vendor_products.id via:purchase_order_line_id
        purchase_order_line_id INTEGER! ->purchase_order_lines.id within:vendor_bill_id
        quantity INTEGER! =1
        unit_price DECIMAL!
        line_total DECIMAL!`,
      vendor_payments: `
        id SERIAL pk
        vendor_bill_id INTEGER! ->vendor_bills.id 0..2 cascade
        bank_account_id INTEGER! ->bank_accounts.id
        method VARCHAR! list:bank_transfer,bank_transfer,cheque
        amount DECIMAL!
        paid_at TIMESTAMP!`,
      budgets: `
        id SERIAL pk
        company_id INTEGER! ->companies.id via:fiscal_period_id
        cost_center_id INTEGER! ->cost_centers.id
        fiscal_period_id INTEGER! ->fiscal_periods.id
        amount DECIMAL! sum:budget_lines.amount
        created_at TIMESTAMP!
        approved_at TIMESTAMP`,
      budget_lines: `
        id SERIAL pk
        budget_id INTEGER! ->budgets.id 1..12 cascade
        gl_account_id INTEGER! ->gl_accounts.id within:budget_id
        amount DECIMAL! list:500.00,1200.00,2500.00,6000.00,15000.00`,
      fixed_assets: `
        id SERIAL pk
        branch_id INTEGER! ->branches.id
        gl_account_id INTEGER ->gl_accounts.id within:branch_id
        asset_number VARCHAR! unique fake:finance.accountNumber
        name VARCHAR! list:Forklift,CNC machine,Delivery van,Server rack,Packing line,Air compressor,Office furniture
        purchase_cost DECIMAL! list:2500.00,8000.00,18500.00,42000.00,120000.00
        useful_life_years INTEGER! list:3,5,7,10
        purchased_at TIMESTAMP!`,
      asset_depreciations: `
        id SERIAL pk
        fixed_asset_id INTEGER! ->fixed_assets.id cascade
        journal_entry_id INTEGER ->journal_entries.id
        amount DECIMAL! list:120.00,310.00,640.00,1250.00
        booked_at TIMESTAMP!`,
    },
  },
  {
    name: 'Human resources',
    tables: {
      positions: `
        id SERIAL pk
        department_id INTEGER! ->departments.id 1..15
        title VARCHAR! list:Accountant,Buyer,Sales manager,Machine operator,Engineer,Warehouse clerk,HR partner,Planner,Team lead
        min_salary DECIMAL! list:24000,30000,36000,42000; max_salary DECIMAL! list:55000,65000,80000,110000`,
      employees: `
        id SERIAL pk
        department_id INTEGER! ->departments.id via:position_id
        position_id INTEGER! ->positions.id
        manager_id INTEGER ->employees.id
        full_name VARCHAR!
        email VARCHAR! unique
        phone VARCHAR
        birth_date DATE!
        status VARCHAR! list:active,active,active,active,on_leave
        hired_at DATE!`,
      employment_contracts: `
        id SERIAL pk
        employee_id INTEGER! ->employees.id 1..3 cascade
        kind VARCHAR! list:permanent,permanent,fixed_term,part_time
        yearly_salary DECIMAL! list:32000,41000,48000,56000,72000
        hours_a_week DECIMAL! match:kind:part_time=20,*=40
        started_on DATE!`,
      attendance_records: `
        id SERIAL pk
        employee_id INTEGER! ->employees.id cascade
        work_date DATE!
        hours_worked DECIMAL! list:7.5,8,8,8,8.5,9
        status VARCHAR! list:present,present,present,remote,late`,
      leave_requests: `
        id SERIAL pk
        employee_id INTEGER! ->employees.id cascade
        approver_id INTEGER ->employees.id within:employee_id
        kind VARCHAR! list:annual,annual,sick,parental,unpaid
        days INTEGER! list:1,2,3,5,10
        status VARCHAR! list:requested,approved
        requested_at TIMESTAMP!
        approved_at TIMESTAMP`,
      payroll_runs: `
        id SERIAL pk
        company_id INTEGER! ->companies.id
        journal_entry_id INTEGER ->journal_entries.id
        total DECIMAL! sum:payslips.total
        status VARCHAR! list:created,approved,processed
        created_at TIMESTAMP!
        approved_at TIMESTAMP
        processed_at TIMESTAMP`,
      payslips: `
        id SERIAL pk
        payroll_run_id INTEGER! ->payroll_runs.id cascade
        employee_id INTEGER! ->employees.id
        total DECIMAL!
        issued_at TIMESTAMP!`,
      payslip_lines: `
        id SERIAL pk
        payslip_id INTEGER! ->payslips.id 1..6 cascade
        kind VARCHAR! list:base_pay,base_pay,overtime,bonus,allowance,income_tax,pension
        amount DECIMAL! match:kind:base_pay=3200,overtime=240,bonus=500,allowance=150,income_tax=-80,pension=-45`,
      benefit_plans: `
        id SERIAL pk
        name VARCHAR! list:Health insurance,Pension,Gym,Meal card,Childcare
        monthly_cost DECIMAL! match:name:Health insurance=180,Pension=220,Gym=35,Meal card=90,Childcare=300
        created_at TIMESTAMP!`,
      employee_benefits: `
        employee_id INTEGER pk ->employees.id cascade
        benefit_plan_id INTEGER pk ->benefit_plans.id cascade
        enrolled_at TIMESTAMP!`,
      job_openings: `
        id SERIAL pk
        position_id INTEGER! ->positions.id
        hiring_manager_id INTEGER ->employees.id within:position_id
        status VARCHAR! list:opened,closed
        opened_at TIMESTAMP!
        closed_at TIMESTAMP`,
      candidates: `
        id SERIAL pk
        full_name VARCHAR!
        email VARCHAR! unique
        phone VARCHAR
        source VARCHAR! list:referral,job_board,linkedin,career_page`,
      job_applications: `
        id SERIAL pk
        job_opening_id INTEGER! ->job_openings.id cascade
        candidate_id INTEGER! ->candidates.id cascade
        stage VARCHAR! list:applied,screening,interview,offer,hired,rejected
        submitted_at TIMESTAMP!`,
      interviews: `
        id SERIAL pk
        job_application_id INTEGER! ->job_applications.id 0..4 cascade
        interviewer_id INTEGER ->employees.id
        rating INTEGER! list:1,2,3,3,4,4,5
        started_at TIMESTAMP!
        ended_at TIMESTAMP`,
      performance_reviews: `
        id SERIAL pk
        employee_id INTEGER! ->employees.id cascade
        reviewer_id INTEGER ->employees.id within:employee_id
        rating INTEGER! list:2,3,3,4,4,5
        summary TEXT list:Meets expectations,Exceeds expectations,Strong team player,Needs support with planning
        submitted_at TIMESTAMP!`,
      training_courses: `
        id SERIAL pk
        name VARCHAR! list:Workplace safety,Data protection,Forklift licence,Leadership basics,Quality standards
        is_mandatory BOOLEAN! =false
        created_at TIMESTAMP!`,
      training_enrollments: `
        employee_id INTEGER pk ->employees.id cascade
        course_id INTEGER pk ->training_courses.id cascade
        enrolled_at TIMESTAMP!
        completed_at TIMESTAMP`,
    },
  },
  {
    name: 'Procurement',
    tables: {
      vendors: `
        id SERIAL pk
        currency_id INTEGER! ->currencies.id
        company_name VARCHAR!
        email VARCHAR!; phone VARCHAR; country VARCHAR!
        rating INTEGER! list:2,3,4,4,5
        created_at TIMESTAMP!`,
      vendor_products: `
        id SERIAL pk
        vendor_id INTEGER! ->vendors.id 1..200 cascade
        product_id INTEGER! ->products.id
        vendor_sku VARCHAR! unique
        price DECIMAL! list:4.20,6.50,8.90,11.00,13.40
        lead_time_days INTEGER! list:3,7,14,30`,
      purchase_requisitions: `
        id SERIAL pk
        requested_by_id INTEGER! ->employees.id
        department_id INTEGER! ->departments.id via:requested_by_id
        status VARCHAR! list:requested,approved
        requested_at TIMESTAMP!
        approved_at TIMESTAMP`,
      requisition_lines: `
        id SERIAL pk
        requisition_id INTEGER! ->purchase_requisitions.id 1..8 cascade
        product_id INTEGER! ->products.id
        quantity INTEGER! list:5,10,25,50,100`,
      vendor_quotes: `
        id SERIAL pk
        requisition_id INTEGER! ->purchase_requisitions.id 1..4 cascade
        vendor_id INTEGER! ->vendors.id
        total DECIMAL!
        status VARCHAR! list:received,received,accepted,declined
        submitted_at TIMESTAMP!
        expires_on DATE!`,
      vendor_quote_lines: `
        id SERIAL pk
        vendor_quote_id INTEGER! ->vendor_quotes.id 1..8 cascade
        vendor_product_id INTEGER! ->vendor_products.id within:vendor_quote_id
        quantity INTEGER! =1
        unit_price DECIMAL!
        line_total DECIMAL!`,
      purchase_orders: `
        id SERIAL pk
        vendor_id INTEGER! ->vendors.id via:vendor_quote_id
        vendor_quote_id INTEGER! ->vendor_quotes.id
        buyer_id INTEGER ->employees.id
        warehouse_id INTEGER! ->warehouses.id
        po_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! list:placed,approved,closed
        subtotal DECIMAL!; tax DECIMAL!; total DECIMAL!
        placed_at TIMESTAMP!
        approved_at TIMESTAMP
        closed_at TIMESTAMP`,
      purchase_order_lines: `
        id SERIAL pk
        purchase_order_id INTEGER! ->purchase_orders.id 1..12 cascade
        vendor_product_id INTEGER! ->vendor_products.id within:purchase_order_id
        quantity INTEGER! =1
        unit_price DECIMAL!
        line_total DECIMAL!`,
      goods_receipts: `
        id SERIAL pk
        purchase_order_id INTEGER! ->purchase_orders.id 0..3
        warehouse_id INTEGER! ->warehouses.id via:purchase_order_id
        received_by_id INTEGER ->employees.id
        created_at TIMESTAMP!`,
      goods_receipt_lines: `
        id SERIAL pk
        goods_receipt_id INTEGER! ->goods_receipts.id 1..12 cascade
        purchase_order_line_id INTEGER! ->purchase_order_lines.id within:goods_receipt_id
        bin_id INTEGER ->warehouse_bins.id within:goods_receipt_id
        accepted INTEGER! list:1,2,5,10; rejected INTEGER! list:0,0,0,0,1`,
    },
  },
  {
    name: 'CRM and sales',
    tables: {
      customers: `
        id SERIAL pk
        account_manager_id INTEGER ->employees.id
        currency_id INTEGER! ->currencies.id
        company_name VARCHAR!
        email VARCHAR! unique; phone VARCHAR
        credit_limit DECIMAL! list:5000,10000,25000,50000
        order_count INTEGER! count:sales_orders
        revenue DECIMAL! sum:sales_orders.total
        created_at TIMESTAMP!`,
      customer_contacts: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id 1..6 cascade
        full_name VARCHAR!
        email VARCHAR!; phone VARCHAR
        job_title VARCHAR fake:person.jobTitle`,
      customer_addresses: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id 1..5 cascade
        kind VARCHAR! list:shipping,shipping,billing
        street VARCHAR!; city VARCHAR!; postal_code VARCHAR; country VARCHAR!`,
      marketing_campaigns: `
        id SERIAL pk
        owner_id INTEGER ->employees.id
        name VARCHAR! list:Trade fair,Spring newsletter,Product launch,Partner webinar,Search ads
        budget DECIMAL! list:1000,2500,8000,20000
        started_at TIMESTAMP!
        ended_on DATE fake:date.future`,
      leads: `
        id SERIAL pk
        campaign_id INTEGER ->marketing_campaigns.id
        owner_id INTEGER ->employees.id
        full_name VARCHAR!
        email VARCHAR!
        company_name VARCHAR
        status VARCHAR! list:new,contacted,qualified,lost
        created_at TIMESTAMP!`,
      opportunities: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id
        lead_id INTEGER ->leads.id
        owner_id INTEGER ->employees.id
        stage VARCHAR! list:discovery,proposal,negotiation,won,lost
        win_percent INTEGER! match:stage:discovery=10,proposal=40,negotiation=70,won=100,lost=0
        expected_value DECIMAL! list:2000,7500,18000,45000
        created_at TIMESTAMP!`,
      sales_activities: `
        id SERIAL pk
        opportunity_id INTEGER! ->opportunities.id cascade
        customer_id INTEGER! ->customers.id via:opportunity_id
        contact_id INTEGER ->customer_contacts.id within:opportunity_id
        kind VARCHAR! list:call,email,meeting,demo
        created_at TIMESTAMP!`,
      quotes: `
        id SERIAL pk
        opportunity_id INTEGER! ->opportunities.id
        customer_id INTEGER! ->customers.id via:opportunity_id
        quote_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! list:sent,accepted,declined
        total DECIMAL!
        sent_at TIMESTAMP!
        expires_on DATE!`,
      quote_lines: `
        id SERIAL pk
        quote_id INTEGER! ->quotes.id 1..10 cascade
        product_id INTEGER! ->products.id
        quantity INTEGER! =1
        unit_price DECIMAL!
        line_total DECIMAL!`,
    },
  },
  {
    name: 'Inventory and warehouses',
    tables: {
      warehouses: `
        id SERIAL pk
        branch_id INTEGER! ->branches.id
        name VARCHAR! list:Central hub,North depot,South depot,Raw materials store,Finished goods store
        address VARCHAR; city VARCHAR!
        created_at TIMESTAMP!`,
      warehouse_bins: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id 1..500 cascade
        code VARCHAR! list:A-01,A-02,A-03,B-01,B-02,C-01,C-02,D-01
        kind VARCHAR! list:shelf,shelf,pallet,floor`,
      product_categories: `
        id SERIAL pk
        parent_id INTEGER ->product_categories.id
        name VARCHAR! list:Raw materials,Components,Finished goods,Packaging,Spare parts,Consumables`,
      products: `
        id SERIAL pk
        category_id INTEGER! ->product_categories.id
        sku VARCHAR! unique
        product_name VARCHAR!
        kind VARCHAR! list:finished,finished,component,raw_material
        list_price DECIMAL! list:19.90,29.00,49.00,79.00,129.00,249.00
        standard_cost DECIMAL! list:4.20,6.50,8.90,11.00,13.40
        created_at TIMESTAMP!`,
      product_lots: `
        id SERIAL pk
        product_id INTEGER! ->products.id 1..40
        lot_number VARCHAR! unique fake:finance.accountNumber
        created_at TIMESTAMP!
        expires_on DATE`,
      serial_numbers: `
        id SERIAL pk
        product_id INTEGER! ->products.id via:lot_id
        lot_id INTEGER! ->product_lots.id
        serial_number VARCHAR! unique fake:vehicle.vin
        status VARCHAR! list:in_stock,in_stock,sold,in_repair`,
      stock_levels: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id via:bin_id
        bin_id INTEGER! ->warehouse_bins.id
        product_id INTEGER! ->products.id via:lot_id
        lot_id INTEGER! ->product_lots.id
        on_hand INTEGER! sum:stock_movements.change
        created_at TIMESTAMP!`,
      stock_movements: `
        id SERIAL pk
        stock_level_id INTEGER! ->stock_levels.id 3..500 cascade
        moved_by_id INTEGER ->employees.id
        change INTEGER! list:120,80,60,48,200,24,-5,-8
        reason VARCHAR! match:change:120=receipt,80=receipt,60=transfer,48=production,200=receipt,24=return,-5=sale,-8=adjustment
        recorded_at TIMESTAMP!`,
      reorder_rules: `
        id SERIAL pk
        product_id INTEGER! ->products.id cascade
        warehouse_id INTEGER! ->warehouses.id cascade
        reorder_point INTEGER! list:10,25,50; order_quantity INTEGER! list:100,250,500`,
      stock_counts: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id
        counted_by_id INTEGER ->employees.id
        status VARCHAR! list:created,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
    },
  },
  {
    name: 'Orders and supply chain',
    tables: {
      sales_orders: `
        id SERIAL pk
        customer_id INTEGER! ->customers.id
        quote_id INTEGER ->quotes.id within:customer_id
        shipping_address_id INTEGER! ->customer_addresses.id within:customer_id
        warehouse_id INTEGER! ->warehouses.id
        sales_rep_id INTEGER ->employees.id
        order_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! list:placed,approved,shipped,delivered
        subtotal DECIMAL!; discount DECIMAL!; tax DECIMAL!; shipping DECIMAL!; total DECIMAL!
        placed_at TIMESTAMP!
        approved_at TIMESTAMP
        shipped_at TIMESTAMP
        delivered_at TIMESTAMP`,
      sales_order_lines: `
        id SERIAL pk
        sales_order_id INTEGER! ->sales_orders.id 1..12 cascade
        product_id INTEGER! ->products.id
        quantity INTEGER! =1
        unit_price DECIMAL!
        line_total DECIMAL!`,
      carriers: `
        id SERIAL pk
        name VARCHAR! list:DHL,UPS,FedEx,Maersk,TCS,DB Schenker
        mode VARCHAR! match:name:Maersk=sea,DB Schenker=rail,*=road`,
      shipments: `
        id SERIAL pk
        sales_order_id INTEGER! ->sales_orders.id 0..3
        warehouse_id INTEGER! ->warehouses.id via:sales_order_id
        carrier_id INTEGER! ->carriers.id
        tracking_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! list:created,shipped,delivered
        created_at TIMESTAMP!
        shipped_at TIMESTAMP
        delivered_at TIMESTAMP`,
      shipment_lines: `
        id SERIAL pk
        shipment_id INTEGER! ->shipments.id 1..12 cascade
        sales_order_line_id INTEGER! ->sales_order_lines.id within:shipment_id
        product_id INTEGER! ->products.id via:sales_order_line_id
        quantity INTEGER! list:1,1,2`,
      transport_routes: `
        id SERIAL pk
        carrier_id INTEGER! ->carriers.id cascade
        from_warehouse_id INTEGER! ->warehouses.id
        to_city VARCHAR!
        transit_days INTEGER! list:1,2,3,5,12`,
      demand_forecasts: `
        id SERIAL pk
        product_id INTEGER! ->products.id cascade
        warehouse_id INTEGER! ->warehouses.id cascade
        forecast_month DATE!
        expected_units INTEGER! list:40,90,150,320,700
        created_at TIMESTAMP!`,
    },
  },
  {
    name: 'Manufacturing',
    tables: {
      work_centers: `
        id SERIAL pk
        branch_id INTEGER! ->branches.id
        name VARCHAR! list:Cutting,Welding,Assembly,Painting,Packing,Testing
        hourly_cost DECIMAL! match:name:Cutting=45,Welding=60,Assembly=38,Painting=42,Packing=25,Testing=50
        hours_a_day INTEGER! list:8,16,24`,
      bills_of_materials: `
        id SERIAL pk
        product_id INTEGER! ->products.id
        revision INTEGER! list:1,1,2,3
        status VARCHAR! list:active,active,draft,retired
        created_at TIMESTAMP!`,
      bom_lines: `
        id SERIAL pk
        bom_id INTEGER! ->bills_of_materials.id 1..15 cascade
        component_id INTEGER! ->products.id
        units_needed DECIMAL! list:1,1,2,4,0.5
        scrap_percent DECIMAL! list:0,1,2.5,5`,
      routing_steps: `
        id SERIAL pk
        bom_id INTEGER! ->bills_of_materials.id 1..8 cascade
        work_center_id INTEGER! ->work_centers.id
        step_number INTEGER! list:10,20,30,40
        planned_minutes INTEGER! list:5,12,20,45`,
      production_orders: `
        id SERIAL pk
        bom_id INTEGER! ->bills_of_materials.id
        product_id INTEGER! ->products.id via:bom_id
        sales_order_id INTEGER ->sales_orders.id
        warehouse_id INTEGER! ->warehouses.id
        planned_quantity INTEGER! list:50,100,250,500
        status VARCHAR! list:created,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
      production_operations: `
        id SERIAL pk
        production_order_id INTEGER! ->production_orders.id 1..8 cascade
        routing_step_id INTEGER! ->routing_steps.id within:production_order_id
        work_center_id INTEGER! ->work_centers.id via:routing_step_id
        operator_id INTEGER ->employees.id
        actual_minutes INTEGER! list:6,11,24,47
        started_at TIMESTAMP!
        ended_at TIMESTAMP`,
      material_consumptions: `
        id SERIAL pk
        production_order_id INTEGER! ->production_orders.id cascade
        bom_line_id INTEGER! ->bom_lines.id within:production_order_id
        lot_id INTEGER ->product_lots.id
        units_used DECIMAL! list:50,100,102,250,255
        recorded_at TIMESTAMP!`,
      quality_checks: `
        id SERIAL pk
        production_order_id INTEGER! ->production_orders.id cascade
        inspector_id INTEGER ->employees.id
        result VARCHAR! list:passed,passed,passed,passed,rework,failed
        defects_found INTEGER! match:result:passed=0,rework=2,failed=7
        processed_at TIMESTAMP!`,
    },
  },
  {
    name: 'Projects',
    tables: {
      projects: `
        id SERIAL pk
        customer_id INTEGER ->customers.id
        manager_id INTEGER! ->employees.id
        cost_center_id INTEGER ->cost_centers.id within:manager_id
        name VARCHAR! list:Plant extension,ERP rollout,New packaging,Customer portal,Energy savings,Product line B
        budget DECIMAL! list:15000,40000,90000,250000
        status VARCHAR! list:created,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
      project_members: `
        project_id INTEGER pk ->projects.id cascade
        employee_id INTEGER pk ->employees.id cascade
        role VARCHAR! list:member,member,member,lead,reviewer
        allocation_percent INTEGER! list:20,50,100
        joined_at TIMESTAMP!`,
      project_milestones: `
        id SERIAL pk
        project_id INTEGER! ->projects.id 1..8 cascade
        name VARCHAR! list:Kick-off,Design approved,First version,Testing done,Go-live
        created_at TIMESTAMP!
        due_date DATE!`,
      project_tasks: `
        id SERIAL pk
        project_id INTEGER! ->projects.id cascade via:milestone_id
        milestone_id INTEGER! ->project_milestones.id
        assignee_id INTEGER ->employees.id
        title VARCHAR! list:Write the plan,Collect requirements,Order parts,Install equipment,Train the team,Review results
        status VARCHAR! list:created,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
      timesheets: `
        id SERIAL pk
        task_id INTEGER! ->project_tasks.id
        project_id INTEGER! ->projects.id via:task_id
        employee_id INTEGER! ->employees.id
        work_date DATE!
        hours DECIMAL! list:1,2,4,6,8
        is_billable BOOLEAN! =true`,
    },
  },
  {
    name: 'Asset maintenance',
    tables: {
      equipment: `
        id SERIAL pk
        fixed_asset_id INTEGER! unique ->fixed_assets.id
        work_center_id INTEGER ->work_centers.id within:fixed_asset_id
        serial_number VARCHAR! unique fake:vehicle.vin
        status VARCHAR! list:running,running,running,down,retired
        registered_at TIMESTAMP!`,
      maintenance_plans: `
        id SERIAL pk
        equipment_id INTEGER! ->equipment.id 1..4 cascade
        name VARCHAR! list:Oil change,Safety inspection,Calibration,Belt replacement
        every_days INTEGER! list:30,90,180,365
        created_at TIMESTAMP!`,
      maintenance_orders: `
        id SERIAL pk
        plan_id INTEGER! ->maintenance_plans.id
        equipment_id INTEGER! ->equipment.id via:plan_id
        technician_id INTEGER ->employees.id
        kind VARCHAR! list:preventive,preventive,corrective
        status VARCHAR! list:created,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
      maintenance_parts: `
        id SERIAL pk
        maintenance_order_id INTEGER! ->maintenance_orders.id 0..5 cascade
        product_id INTEGER! ->products.id
        units_used INTEGER! list:1,1,2,4`,
      equipment_inspections: `
        id SERIAL pk
        equipment_id INTEGER! ->equipment.id cascade
        inspector_id INTEGER ->employees.id
        result VARCHAR! list:compliant,compliant,compliant,minor_findings,not_compliant
        submitted_at TIMESTAMP!
        expires_on DATE!`,
    },
  },
  {
    name: 'Product lifecycle',
    tables: {
      product_revisions: `
        id SERIAL pk
        product_id INTEGER! ->products.id 1..6 cascade
        revision VARCHAR! list:A,B,C,D
        stage VARCHAR! list:concept,design,prototype,released,retired
        created_at TIMESTAMP!`,
      design_documents: `
        id SERIAL pk
        product_revision_id INTEGER! ->product_revisions.id cascade
        author_id INTEGER ->employees.id
        file_name VARCHAR! fake:system.fileName
        kind VARCHAR! list:drawing,specification,test_report,certificate
        created_at TIMESTAMP!`,
      engineering_changes: `
        id SERIAL pk
        product_revision_id INTEGER! ->product_revisions.id
        requested_by_id INTEGER ->employees.id
        reason VARCHAR! list:cost_reduction,quality,customer_request,regulation
        status VARCHAR! list:requested,approved,closed
        requested_at TIMESTAMP!
        approved_at TIMESTAMP
        closed_at TIMESTAMP`,
      engineering_change_items: `
        id SERIAL pk
        engineering_change_id INTEGER! ->engineering_changes.id 1..6 cascade
        bom_line_id INTEGER! ->bom_lines.id
        action VARCHAR! list:replace,add,remove,adjust`,
    },
  },
  {
    name: 'Ecommerce',
    tables: {
      sales_channels: `
        id SERIAL pk
        company_id INTEGER! ->companies.id
        name VARCHAR! list:Web shop,Amazon,eBay,Daraz,Mobile app,B2B portal
        is_active BOOLEAN! =true
        created_at TIMESTAMP!`,
      channel_listings: `
        id SERIAL pk
        channel_id INTEGER! ->sales_channels.id cascade
        product_id INTEGER! ->products.id cascade
        sale_price DECIMAL! list:17.90,27.50,45.00,75.00,119.00,229.00
        is_published BOOLEAN! =true
        created_at TIMESTAMP!
        last_synced_at TIMESTAMP`,
      online_orders: `
        id SERIAL pk
        channel_id INTEGER! ->sales_channels.id
        sales_order_id INTEGER! unique ->sales_orders.id cascade
        external_reference VARCHAR! unique fake:string.nanoid
        submitted_at TIMESTAMP!`,
      price_lists: `
        id SERIAL pk
        channel_id INTEGER ->sales_channels.id
        currency_id INTEGER! ->currencies.id
        name VARCHAR! list:Retail,Wholesale,Partner,Seasonal
        created_at TIMESTAMP!
        expires_on DATE`,
      price_list_items: `
        price_list_id INTEGER pk ->price_lists.id cascade
        product_id INTEGER pk ->products.id cascade
        sale_price DECIMAL! list:17.90,27.50,45.00,75.00,119.00,229.00`,
    },
  },
  {
    name: 'Analytics',
    tables: {
      kpis: `
        id SERIAL pk
        owner_id INTEGER ->employees.id
        name VARCHAR! list:Gross margin,On-time delivery,Stock turnover,Days sales outstanding,Scrap rate
        unit VARCHAR! match:name:Gross margin=percent,On-time delivery=percent,Scrap rate=percent,Stock turnover=times,Days sales outstanding=days
        target DECIMAL! match:name:Gross margin=40,On-time delivery=95,Scrap rate=2,Stock turnover=8,Days sales outstanding=35`,
      kpi_values: `
        id SERIAL pk
        kpi_id INTEGER! ->kpis.id cascade
        branch_id INTEGER! ->branches.id cascade
        fiscal_period_id INTEGER ->fiscal_periods.id within:branch_id
        value DECIMAL! list:3.1,12,37.5,41.2,88,93.4,96.1
        recorded_at TIMESTAMP!`,
      dashboards: `
        id SERIAL pk
        owner_id INTEGER! ->employees.id
        name VARCHAR! list:Management overview,Sales today,Plant floor,Cash position,Supplier scorecard
        created_at TIMESTAMP!`,
      dashboard_widgets: `
        id SERIAL pk
        dashboard_id INTEGER! ->dashboards.id 1..10 cascade
        kpi_id INTEGER! ->kpis.id cascade
        chart VARCHAR! list:line,bar,number,table
        position INTEGER! list:1,2,3,4,5,6`,
    },
  },
  {
    name: 'Governance and risk',
    tables: {
      system_users: `
        id SERIAL pk
        employee_id INTEGER! unique ->employees.id cascade
        username VARCHAR! unique
        is_active BOOLEAN! =true
        created_at TIMESTAMP!
        last_login_at TIMESTAMP`,
      system_roles: `
        id SERIAL pk
        name VARCHAR! list:Accountant,Approver,Buyer,Warehouse clerk,Auditor,Administrator
        module VARCHAR! match:name:Accountant=finance,Approver=finance,Buyer=procurement,Warehouse clerk=inventory,Auditor=compliance,Administrator=all`,
      user_roles: `
        user_id INTEGER pk ->system_users.id cascade
        role_id INTEGER pk ->system_roles.id cascade
        granted_at TIMESTAMP!`,
      audit_logs: `
        id SERIAL pk
        user_id INTEGER ->system_users.id
        action VARCHAR! list:created,updated,approved,deleted,exported
        table_name VARCHAR! list:journal_entries,purchase_orders,employees,products,vendor_bills
        record_id INTEGER!
        ip_address VARCHAR fake:internet.ip
        recorded_at TIMESTAMP!`,
      compliance_policies: `
        id SERIAL pk
        owner_id INTEGER ->employees.id
        name VARCHAR! list:Data protection,Anti-bribery,Workplace safety,Segregation of duties,Export control
        published_at TIMESTAMP!
        renews_on DATE!`,
      risks: `
        id SERIAL pk
        policy_id INTEGER ->compliance_policies.id
        department_id INTEGER! ->departments.id
        owner_id INTEGER ->employees.id within:department_id
        title VARCHAR! list:Supplier goes bankrupt,Data leak,Machine accident,Currency loss,Key person leaves
        likelihood INTEGER! list:1,2,2,3,4; impact INTEGER! list:1,2,3,4,5
        created_at TIMESTAMP!`,
      compliance_checks: `
        id SERIAL pk
        policy_id INTEGER! ->compliance_policies.id cascade
        checked_by_id INTEGER ->system_users.id
        result VARCHAR! list:passed,passed,passed,finding
        submitted_at TIMESTAMP!`,
    },
  },
];
