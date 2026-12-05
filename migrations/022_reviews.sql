-- Customer reviews (2026-12). A customer rates a completed booking once, 1-5 stars with an optional comment.
-- New reviews wait for staff: only 'published' ones are shown in the app and on the website. Safe to re-run.
CREATE TABLE IF NOT EXISTS reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (char_length(comment) <= 1000),
  -- The name shown publicly, fixed when the review is written: first name and last initial ("Sarah K.").
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'hidden')),
  moderated_by uuid REFERENCES staff_users(id),
  moderated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_status_created_idx ON reviews (status, created_at DESC);
CREATE INDEX IF NOT EXISTS reviews_customer_idx ON reviews (customer_id);
