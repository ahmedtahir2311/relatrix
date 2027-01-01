import type { ModuleText } from '../design-text';

/** A warehouse, from the dock to the shelf and out again. Stock is the sum of its movements. */
export const WMS: ModuleText[] = [
  {
    name: 'Warehouse layout',
    tables: {
      warehouses: `
        id SERIAL pk
        code VARCHAR! unique fake:finance.accountNumber
        name VARCHAR! list:Central hub,North depot,South depot,Port facility,Airport cross-dock,Returns centre
        address VARCHAR; city VARCHAR!; country VARCHAR!
        time_zone VARCHAR! list:UTC,Europe/Berlin,America/New_York,Asia/Karachi,Asia/Singapore
        is_active BOOLEAN! =true
        opened_at TIMESTAMP!`,
      zones: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id 1..12 cascade
        name VARCHAR! list:Receiving,Bulk storage,Forward pick,Cold room,Packing,Dispatch,Quarantine
        temperature VARCHAR! match:name:Receiving=ambient,Bulk storage=ambient,Forward pick=ambient,Cold room=chilled,Packing=ambient,Dispatch=ambient,Quarantine=ambient
        pick_priority INTEGER! list:1,2,3,4,5`,
      aisles: `
        id SERIAL pk
        zone_id INTEGER! ->zones.id 1..20 cascade
        code VARCHAR! list:A01,A02,A03,B01,B02,B03,C01,C02,D01`,
      locations: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id cascade via:zone_id
        zone_id INTEGER! ->zones.id cascade
        aisle_id INTEGER ->aisles.id within:zone_id
        barcode VARCHAR! unique
        kind VARCHAR! list:shelf,shelf,shelf,pallet,floor,dock
        max_weight_kg DECIMAL! list:50,100,250,1000,1500
        is_blocked BOOLEAN! =false`,
      warehouse_staff: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id 1..200
        supervisor_id INTEGER ->warehouse_staff.id
        full_name VARCHAR!
        email VARCHAR! unique
        job VARCHAR! list:Picker,Picker,Packer,Forklift driver,Receiver,Supervisor
        hired_at DATE!`,
    },
  },
  {
    name: 'Products and units',
    tables: {
      product_categories: `
        id SERIAL pk
        parent_id INTEGER ->product_categories.id
        name VARCHAR! fake:commerce.department`,
      units_of_measure: `
        id SERIAL pk
        code VARCHAR! list:EA,BOX,CASE,PALLET,KG,L
        name VARCHAR! match:code:EA=Each,BOX=Box,CASE=Case,PALLET=Pallet,KG=Kilogram,L=Litre
        units_each INTEGER! match:code:EA=1,BOX=10,CASE=24,PALLET=480,KG=1,L=1`,
      products: `
        id SERIAL pk
        category_id INTEGER! ->product_categories.id
        base_unit_id INTEGER! ->units_of_measure.id
        sku VARCHAR! unique
        product_name VARCHAR!
        barcode VARCHAR! unique
        weight_kg DECIMAL! list:0.25,0.50,1.20,2.50,7.80,15.00
        price DECIMAL! list:9.90,14.50,24.90,39.00,59.00,89.00,129.00,249.00
        reorder_point INTEGER! list:10,25,50,100
        is_lot_tracked BOOLEAN! =false; is_serialized BOOLEAN! =false
        created_at TIMESTAMP!`,
      product_units: `
        id SERIAL pk
        product_id INTEGER! ->products.id 1..4 cascade
        unit_id INTEGER! ->units_of_measure.id
        length_cm DECIMAL! list:10,20,40,60,120; width_cm DECIMAL! list:10,15,30,40,80; height_cm DECIMAL! list:5,10,25,40,150`,
      lots_batches: `
        id SERIAL pk
        product_id INTEGER! ->products.id 1..30
        supplier_id INTEGER ->suppliers.id
        lot_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! list:released,released,released,on_hold,recalled
        created_at TIMESTAMP!
        expires_on DATE!`,
      serial_numbers: `
        id SERIAL pk
        product_id INTEGER! ->products.id via:lot_id
        lot_id INTEGER! ->lots_batches.id
        location_id INTEGER ->locations.id
        serial_number VARCHAR! unique fake:vehicle.vin
        status VARCHAR! list:in_stock,in_stock,in_stock,shipped,returned,scrapped
        registered_at TIMESTAMP!`,
    },
  },
  {
    name: 'Inventory and ledger',
    tables: {
      inventory_balances: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id via:location_id
        location_id INTEGER! ->locations.id
        product_id INTEGER! ->products.id via:lot_id
        lot_id INTEGER! ->lots_batches.id
        on_hand INTEGER! sum:inventory_transactions.change
        reserved INTEGER! =0 list:0,0,0,1,2
        created_at TIMESTAMP!
        last_counted_at TIMESTAMP`,
      inventory_transactions: `
        id SERIAL pk
        balance_id INTEGER! ->inventory_balances.id 3..500 cascade
        product_id INTEGER! ->products.id via:balance_id
        staff_id INTEGER ->warehouse_staff.id within:balance_id
        change INTEGER! list:120,80,60,48,200,24,-5,-8
        reason VARCHAR! match:change:120=receipt,80=receipt,60=transfer_in,48=receipt,200=receipt,24=customer_return,-5=pick,-8=adjustment
        reference VARCHAR! fake:finance.accountNumber
        recorded_at TIMESTAMP!`,
      stock_reservations: `
        id SERIAL pk
        balance_id INTEGER ->inventory_balances.id within:order_item_id
        order_item_id INTEGER! ->fulfillment_order_items.id cascade
        quantity INTEGER! list:1,1,2,3
        created_at TIMESTAMP!
        expires_at TIMESTAMP!`,
      replenishment_rules: `
        id SERIAL pk
        product_id INTEGER! ->products.id 0..3 cascade
        location_id INTEGER! ->locations.id
        min_quantity INTEGER! list:5,10,20; max_quantity INTEGER! list:50,100,200
        is_active BOOLEAN! =true`,
    },
  },
  {
    name: 'Inbound',
    tables: {
      suppliers: `
        id SERIAL pk
        company_name VARCHAR!
        email VARCHAR!; phone VARCHAR; country VARCHAR!
        lead_time_days INTEGER! list:3,7,14,21,45
        created_at TIMESTAMP!`,
      inbound_shipments: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id
        supplier_id INTEGER! ->suppliers.id
        dock_location_id INTEGER ->locations.id within:warehouse_id
        asn_number VARCHAR! unique fake:finance.accountNumber
        status VARCHAR! list:announced,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
      inbound_items: `
        id SERIAL pk
        inbound_shipment_id INTEGER! ->inbound_shipments.id 1..20 cascade
        product_id INTEGER! ->products.id via:lot_id
        lot_id INTEGER! ->lots_batches.id
        unit_id INTEGER! ->units_of_measure.id
        expected_quantity INTEGER! list:24,48,120,240,480
        received_quantity INTEGER! match:expected_quantity:24=24,48=46,120=120,240=240,480=478`,
      quality_inspections: `
        id SERIAL pk
        inbound_item_id INTEGER! ->inbound_items.id 0..2 cascade
        inspector_id INTEGER ->warehouse_staff.id
        result VARCHAR! list:passed,passed,passed,passed,damaged,wrong_item
        notes TEXT list:Nothing to report,Nothing to report,Two boxes crushed,Labels missing
        processed_at TIMESTAMP!`,
      putaway_tasks: `
        id SERIAL pk
        inbound_item_id INTEGER! ->inbound_items.id 1..3 cascade
        to_location_id INTEGER! ->locations.id
        assigned_to_id INTEGER ->warehouse_staff.id within:to_location_id
        quantity INTEGER! list:12,24,48,60
        status VARCHAR! list:created,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
    },
  },
  {
    name: 'Outbound',
    tables: {
      customers: `
        id SERIAL pk
        full_name VARCHAR!
        email VARCHAR! unique
        phone VARCHAR
        street VARCHAR!; city VARCHAR!; country VARCHAR!
        created_at TIMESTAMP!`,
      fulfillment_orders: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id
        customer_id INTEGER! ->customers.id
        order_number VARCHAR! unique fake:finance.accountNumber
        priority VARCHAR! list:standard,standard,standard,express,same_day
        status VARCHAR! list:placed,packed,shipped,delivered
        total DECIMAL!
        placed_at TIMESTAMP!
        packed_at TIMESTAMP
        shipped_at TIMESTAMP
        delivered_at TIMESTAMP`,
      fulfillment_order_items: `
        id SERIAL pk
        order_id INTEGER! ->fulfillment_orders.id 1..10 cascade
        product_id INTEGER! ->products.id
        quantity INTEGER! =1
        unit_price DECIMAL!
        line_total DECIMAL!`,
      pick_waves: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id
        strategy VARCHAR! list:batch,zone,single_order
        created_at TIMESTAMP!
        processed_at TIMESTAMP`,
      pick_lists: `
        id SERIAL pk
        order_id INTEGER! ->fulfillment_orders.id 1..2 cascade
        wave_id INTEGER ->pick_waves.id within:order_id
        picker_id INTEGER ->warehouse_staff.id within:order_id
        status VARCHAR! list:created,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
      pick_tasks: `
        id SERIAL pk
        pick_list_id INTEGER! ->pick_lists.id 1..12 cascade
        order_item_id INTEGER! ->fulfillment_order_items.id within:pick_list_id
        balance_id INTEGER ->inventory_balances.id within:order_item_id
        quantity INTEGER! list:1,1,1,2,3
        sequence INTEGER! list:1,2,3,4,5,6
        processed_at TIMESTAMP`,
      carriers: `
        id SERIAL pk
        name VARCHAR! list:DHL,UPS,FedEx,TCS,Leopards,DPD,Aramex
        service_level VARCHAR! list:ground,ground,express,overnight`,
      shipments: `
        id SERIAL pk
        order_id INTEGER! ->fulfillment_orders.id 1..2 cascade
        warehouse_id INTEGER! ->warehouses.id via:order_id
        carrier_id INTEGER! ->carriers.id
        tracking_number VARCHAR! unique fake:finance.accountNumber
        weight_kg DECIMAL! list:0.80,1.50,3.20,8.00,21.50
        status VARCHAR! list:created,shipped,delivered
        created_at TIMESTAMP!
        shipped_at TIMESTAMP
        delivered_at TIMESTAMP`,
      packages: `
        id SERIAL pk
        shipment_id INTEGER! ->shipments.id 1..4 cascade
        packed_by_id INTEGER ->warehouse_staff.id within:shipment_id
        label_barcode VARCHAR! unique
        box_size VARCHAR! list:S,S,M,M,L,XL
        packed_at TIMESTAMP!`,
      shipment_items: `
        id SERIAL pk
        shipment_id INTEGER! ->shipments.id 1..10 cascade
        order_item_id INTEGER! ->fulfillment_order_items.id within:shipment_id
        package_id INTEGER ->packages.id within:shipment_id
        product_id INTEGER! ->products.id via:order_item_id
        quantity INTEGER! list:1,1,1,2`,
    },
  },
  {
    name: 'Counts and returns',
    tables: {
      cycle_counts: `
        id SERIAL pk
        warehouse_id INTEGER! ->warehouses.id
        zone_id INTEGER ->zones.id within:warehouse_id
        counted_by_id INTEGER ->warehouse_staff.id within:warehouse_id
        status VARCHAR! list:scheduled,started,completed
        created_at TIMESTAMP!
        started_at TIMESTAMP
        completed_at TIMESTAMP`,
      cycle_count_lines: `
        id SERIAL pk
        cycle_count_id INTEGER! ->cycle_counts.id 1..40 cascade
        balance_id INTEGER ->inventory_balances.id within:cycle_count_id
        expected_quantity INTEGER! list:20,48,75,120
        counted_quantity INTEGER! match:expected_quantity:20=20,48=47,75=75,120=120
        difference INTEGER! match:expected_quantity:20=0,48=-1,75=0,120=0`,
      stock_adjustments: `
        id SERIAL pk
        cycle_count_line_id INTEGER! ->cycle_count_lines.id 0..1 cascade
        approved_by_id INTEGER ->warehouse_staff.id
        reason VARCHAR! list:miscount,damaged,lost,found
        created_at TIMESTAMP!
        approved_at TIMESTAMP`,
      rma_returns: `
        id SERIAL pk
        order_id INTEGER! ->fulfillment_orders.id 0..2
        customer_id INTEGER! ->customers.id via:order_id
        warehouse_id INTEGER! ->warehouses.id via:order_id
        rma_number VARCHAR! unique fake:finance.accountNumber
        reason VARCHAR! list:damaged,wrong_item,too_late,no_longer_needed
        status VARCHAR! list:requested,approved,processed,closed
        requested_at TIMESTAMP!
        approved_at TIMESTAMP
        processed_at TIMESTAMP
        closed_at TIMESTAMP`,
      rma_return_items: `
        id SERIAL pk
        rma_return_id INTEGER! ->rma_returns.id 1..5 cascade
        order_item_id INTEGER! ->fulfillment_order_items.id within:rma_return_id
        to_location_id INTEGER ->locations.id within:rma_return_id
        quantity INTEGER! list:1,1,1,2
        condition VARCHAR! list:sellable,sellable,damaged,opened`,
    },
  },
];
