-- Indexes for foreign keys used on busy paths (2026-12 audit). Without them each lookup, and each delete of a parent
-- row, scans the whole child table, which gets slower as bookings and payments pile up. Staff-only references
-- (created_by, recorded_by, ...) are left out: they are rarely queried. IF NOT EXISTS keeps this safe to re-run.
CREATE INDEX IF NOT EXISTS payments_customer ON payments(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS refunds_payment ON refunds(payment_id);
CREATE INDEX IF NOT EXISTS refunds_booking ON refunds(booking_id);
CREATE INDEX IF NOT EXISTS driver_assignments_booking ON driver_assignments(booking_id);
CREATE INDEX IF NOT EXISTS bookings_driver ON bookings(driver_id) WHERE driver_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bookings_offer ON bookings(offer_id) WHERE offer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS offer_redemptions_offer ON offer_redemptions(offer_id);
CREATE INDEX IF NOT EXISTS offer_redemptions_customer ON offer_redemptions(customer_id);
CREATE INDEX IF NOT EXISTS offer_redemptions_booking ON offer_redemptions(booking_id);
CREATE INDEX IF NOT EXISTS notifications_booking ON notifications(booking_id) WHERE booking_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS booking_extensions_order ON booking_extensions(order_id);
CREATE INDEX IF NOT EXISTS email_outbox_customer ON email_outbox(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS push_outbox_customer ON push_outbox(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS push_outbox_booking ON push_outbox(booking_id) WHERE booking_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS push_tickets_outbox ON push_tickets(outbox_id);
CREATE INDEX IF NOT EXISTS pricing_rules_vehicle ON pricing_rules(vehicle_id) WHERE vehicle_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS pricing_rules_event_type ON pricing_rules(event_type_id) WHERE event_type_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS vehicle_event_types_event ON vehicle_event_types(event_type_id);
