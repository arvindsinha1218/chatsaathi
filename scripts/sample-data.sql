-- ChatSaathi sample data for local demos. NEVER run against production.
--
-- Fills one business (found by the owner's email) with example conversations, leads,
-- knowledge base entries, a business profile and usage, so every dashboard page has content.
-- Safe to re-run: previous sample rows (phone numbers starting 919000, storage keys sample/...)
-- are removed first. Sample knowledge entries have no embeddings, so AI answers still need
-- a real OPENAI_API_KEY and a reindex of your own content.
--
-- Usage (dev compose):
--   docker compose -f docker-compose.dev.yml -p chatsaathi-dev exec -T postgres \
--     psql -U postgres -d assistantdb -v email=demo@chatsaathi.test < scripts/sample-data.sql

\set ON_ERROR_STOP on

SELECT tenant_id AS tid FROM users WHERE email = lower(:'email') \gset
\echo Seeding sample data for tenant :tid

BEGIN;

-- ---------- clean previous sample rows ----------
DELETE FROM messages WHERE tenant_id = :'tid' AND conversation_id IN (
    SELECT c.id FROM conversations c JOIN contacts k ON k.id = c.contact_id
    WHERE c.tenant_id = :'tid' AND k.phone_number LIKE '919000%');
DELETE FROM leads WHERE tenant_id = :'tid' AND phone_number LIKE '919000%';
DELETE FROM conversations WHERE tenant_id = :'tid' AND contact_id IN (
    SELECT id FROM contacts WHERE tenant_id = :'tid' AND phone_number LIKE '919000%');
DELETE FROM contacts WHERE tenant_id = :'tid' AND phone_number LIKE '919000%';
DELETE FROM knowledge_documents WHERE tenant_id = :'tid' AND storage_key LIKE 'sample/%';
DELETE FROM usage_records WHERE id IN (
    md5(:'tid' || 'sample-AI_REPLY')::uuid, md5(:'tid' || 'sample-AI_TOKENS')::uuid,
    md5(:'tid' || 'sample-INBOUND_MESSAGE')::uuid, md5(:'tid' || 'sample-OUTBOUND_MESSAGE')::uuid);

-- ---------- business profile (only fills empty fields) ----------
UPDATE tenants SET
    description    = coalesce(description, 'Computer training institute offering job-oriented courses in Java Full Stack, Python & Data Science and AWS Cloud, with placement support.'),
    address        = coalesce(address, '2nd Floor, Sai Plaza, FC Road, Pune 411004'),
    business_hours = coalesce(business_hours, 'Mon–Sat, 9 AM – 8 PM'),
    contact_phone  = coalesce(contact_phone, '+91 90000 00000'),
    website        = coalesce(website, 'https://democoaching.example')
WHERE id = :'tid';

-- ---------- 1. Priya: fees question answered by AI, qualified lead ----------
WITH k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, opt_in_status, created_at)
    VALUES (gen_random_uuid(), :'tid', '919000000101', 'Priya Sharma', 'OPTED_IN', now() - interval '130 minutes')
    RETURNING id, phone_number, name),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, 'OPEN', true, now() - interval '119 minutes', now() - interval '120 minutes', now() - interval '130 minutes' FROM k
    RETURNING id),
l AS (
    INSERT INTO leads (id, tenant_id, contact_id, name, phone_number, enquiry, source, status, notes, created_at, updated_at)
    SELECT gen_random_uuid(), :'tid', k.id, k.name, k.phone_number, 'Java Full Stack, weekday evening batch starting 15 Dec', 'WHATSAPP_AI', 'QUALIFIED', 'Wants to pay in two instalments', now() - interval '125 minutes', now() - interval '60 minutes' FROM k)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id, CASE WHEN m.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       m.dir, m.sender, 'text', m.body, m.status, now() - make_interval(secs => m.s)
FROM c, (VALUES
    ('INBOUND',  'CUSTOMER', 'Hi, what is the fee for the Java Full Stack course?', 'RECEIVED', 7800),
    ('OUTBOUND', 'AI',       'Hello Priya! The Java Full Stack course is ₹15,000 for 3 months and covers Core Java, Spring Boot, React and a live project. You can pay in two instalments. Would you like weekday or weekend batch details?', 'READ', 7792),
    ('INBOUND',  'CUSTOMER', 'Weekday evening please. What are the timings?', 'RECEIVED', 7500),
    ('OUTBOUND', 'AI',       'Weekday evening batches run Monday to Friday, 7 PM to 9 PM. The next batch starts on 15 December. Shall I ask our admissions team to contact you about a seat?', 'READ', 7493),
    ('INBOUND',  'CUSTOMER', 'Yes please', 'RECEIVED', 7200),
    ('OUTBOUND', 'AI',       'Thank you! I have passed your details to our admissions team. They will call you today to confirm your seat.', 'READ', 7140)
) AS m(dir, sender, body, status, s);

-- ---------- 2. Rahul: asked for a discount, handed to the team (waiting) ----------
WITH k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, created_at)
    VALUES (gen_random_uuid(), :'tid', '919000000102', 'Rahul Verma', now() - interval '30 minutes')
    RETURNING id, phone_number, name),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, 'HUMAN_HANDOVER', false, now() - interval '26 minutes', now() - interval '26 minutes', now() - interval '30 minutes' FROM k
    RETURNING id),
l AS (
    INSERT INTO leads (id, tenant_id, contact_id, name, phone_number, enquiry, source, status, created_at, updated_at)
    SELECT gen_random_uuid(), :'tid', k.id, k.name, k.phone_number, 'Java weekend batch, asked about a discount for full payment', 'WHATSAPP_AI', 'NEW', now() - interval '26 minutes', now() - interval '26 minutes' FROM k)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id, CASE WHEN m.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       m.dir, m.sender, 'text', m.body, m.status, now() - make_interval(secs => m.s)
FROM c, (VALUES
    ('INBOUND',  'CUSTOMER', 'Hello, is there a weekend batch for Java?', 'RECEIVED', 1800),
    ('OUTBOUND', 'AI',       'Yes! Weekend batches run Saturday and Sunday, 10 AM to 1 PM. The next one starts on 14 December, and the fee is ₹15,000.', 'READ', 1793),
    ('INBOUND',  'CUSTOMER', 'Can I get a discount if I pay the full amount today?', 'RECEIVED', 1560),
    ('OUTBOUND', 'SYSTEM',   'Thank you for your message. I''m connecting you with our team, and someone will reply to you shortly.', 'DELIVERED', 1553)
) AS m(dir, sender, body, status, s);

-- ---------- 3. Ananya: demo class request ----------
WITH k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, created_at)
    VALUES (gen_random_uuid(), :'tid', '919000000103', 'Ananya Iyer', now() - interval '27 hours')
    RETURNING id, phone_number, name),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, 'OPEN', true, now() - interval '26 hours 50 minutes', now() - interval '26 hours 51 minutes', now() - interval '27 hours' FROM k
    RETURNING id),
l AS (
    INSERT INTO leads (id, tenant_id, contact_id, name, phone_number, enquiry, source, status, created_at, updated_at)
    SELECT gen_random_uuid(), :'tid', k.id, k.name, k.phone_number, 'Python & Data Science, wants to attend Saturday demo class', 'WHATSAPP_AI', 'NEW', now() - interval '26 hours 50 minutes', now() - interval '26 hours 50 minutes' FROM k)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id, CASE WHEN m.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       m.dir, m.sender, 'text', m.body, m.status, now() - make_interval(secs => m.s)
FROM c, (VALUES
    ('INBOUND',  'CUSTOMER', 'Do you have a Python data science course?', 'RECEIVED', 97200),
    ('OUTBOUND', 'AI',       'Yes. Our Python & Data Science course runs for 4 months and covers Python, Pandas, SQL, Power BI and machine learning basics. The fee is ₹22,000. We also run a free demo class every Saturday at 11 AM.', 'READ', 97192),
    ('INBOUND',  'CUSTOMER', 'Can I attend the demo this Saturday?', 'RECEIVED', 96660),
    ('OUTBOUND', 'AI',       'Of course! I have noted your interest in Saturday''s demo class. Our team will send you the details and confirm your spot.', 'READ', 96652)
) AS m(dir, sender, body, status, s);

-- ---------- 4. Mohammed: placement question, team closed the admission ----------
WITH k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, created_at)
    VALUES (gen_random_uuid(), :'tid', '919000000104', 'Mohammed Faiz', now() - interval '3 days 2 hours')
    RETURNING id, phone_number, name),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, 'CLOSED', false, now() - interval '3 days', now() - interval '3 days 10 minutes', now() - interval '3 days 2 hours' FROM k
    RETURNING id),
l AS (
    INSERT INTO leads (id, tenant_id, contact_id, name, phone_number, enquiry, source, status, notes, created_at, updated_at)
    SELECT gen_random_uuid(), :'tid', k.id, k.name, k.phone_number, 'Java Full Stack with placement support', 'WHATSAPP_AI', 'CONVERTED', 'Paid in full. Joined 15 Dec weekday batch.', now() - interval '3 days 2 hours', now() - interval '3 days' FROM k)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id, CASE WHEN m.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       m.dir, m.sender, 'text', m.body, m.status, now() - make_interval(secs => m.s)
FROM c, (VALUES
    ('INBOUND',  'CUSTOMER', 'Do you provide placement assistance?', 'RECEIVED', 266400),
    ('OUTBOUND', 'AI',       'Yes. Every course includes resume reviews, mock interviews and referrals to our hiring partners. Placement support continues for 6 months after the course ends.', 'READ', 266392),
    ('INBOUND',  'CUSTOMER', 'Great. I want to join. How do I pay?', 'RECEIVED', 265800),
    ('OUTBOUND', 'SYSTEM',   'Thank you for your message. I''m connecting you with our team, and someone will reply to you shortly.', 'READ', 265793),
    ('OUTBOUND', 'AGENT',    'Hi Faiz, this is Neha from admissions. You can pay at our centre by cash, card or UPI. I will share your batch details once the payment is done.', 'READ', 262800),
    ('INBOUND',  'CUSTOMER', 'Paid at the centre just now. Thank you!', 'RECEIVED', 259800),
    ('OUTBOUND', 'AGENT',    'Received, thank you! Welcome to the batch starting 15 December. See you there.', 'READ', 259200)
) AS m(dir, sender, body, status, s);

-- ---------- 5. Sneha: Hinglish enquiry answered in Hinglish ----------
WITH k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, created_at)
    VALUES (gen_random_uuid(), :'tid', '919000000105', 'Sneha Patil', now() - interval '5 days 3 hours')
    RETURNING id, phone_number, name),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, 'OPEN', true, now() - interval '5 days 2 hours 50 minutes', now() - interval '5 days 2 hours 51 minutes', now() - interval '5 days 3 hours' FROM k
    RETURNING id),
l AS (
    INSERT INTO leads (id, tenant_id, contact_id, name, phone_number, enquiry, source, status, notes, created_at, updated_at)
    SELECT gen_random_uuid(), :'tid', k.id, k.name, k.phone_number, 'AWS Cloud course, weekend online batch', 'WHATSAPP_AI', 'CONTACTED', 'Called on Friday, will decide after salary credit', now() - interval '5 days 3 hours', now() - interval '4 days' FROM k)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id, CASE WHEN m.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       m.dir, m.sender, 'text', m.body, m.status, now() - make_interval(secs => m.s)
FROM c, (VALUES
    ('INBOUND',  'CUSTOMER', 'AWS course ka fees kitna hai?', 'RECEIVED', 442800),
    ('OUTBOUND', 'AI',       'Namaste Sneha! AWS Cloud course ki fees ₹18,000 hai aur duration 2 months hai. Isme EC2, S3, IAM, Lambda aur certification preparation cover hota hai. Aap weekday batch prefer karengi ya weekend?', 'READ', 442792),
    ('INBOUND',  'CUSTOMER', 'Weekend. Online bhi hai kya?', 'RECEIVED', 442260),
    ('OUTBOUND', 'AI',       'Haan, weekend batch online aur classroom dono mode me available hai. Online classes live hoti hain aur har class ki recording bhi milti hai.', 'READ', 442252)
) AS m(dir, sender, body, status, s);

-- ---------- 6. Karan: complaint, team replied, customer wrote back (waiting) ----------
WITH k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, created_at)
    VALUES (gen_random_uuid(), :'tid', '919000000106', 'Karan Mehta', now() - interval '20 hours')
    RETURNING id),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, 'HUMAN_HANDOVER', false, now() - interval '18 hours', now() - interval '18 hours', now() - interval '20 hours' FROM k
    RETURNING id)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id, CASE WHEN m.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       m.dir, m.sender, 'text', m.body, m.status, now() - make_interval(secs => m.s)
FROM c, (VALUES
    ('INBOUND',  'CUSTOMER', 'My class was cancelled twice this week without any notice. This is not acceptable.', 'RECEIVED', 72000),
    ('OUTBOUND', 'SYSTEM',   'Thank you for your message. I''m connecting you with our team, and someone will reply to you shortly.', 'READ', 71993),
    ('OUTBOUND', 'AGENT',    'Hi Karan, I am really sorry about this. One of our trainers was unwell. We will add two make-up sessions this weekend and share the schedule by tonight.', 'READ', 68400),
    ('INBOUND',  'CUSTOMER', 'Okay. Please make sure it does not happen again.', 'RECEIVED', 64800)
) AS m(dir, sender, body, status, s);

-- ---------- 7. Divya: location question ----------
WITH k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, created_at)
    VALUES (gen_random_uuid(), :'tid', '919000000107', 'Divya Nair', now() - interval '8 days 5 hours')
    RETURNING id),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, 'OPEN', true, now() - interval '8 days 4 hours 55 minutes', now() - interval '8 days 4 hours 56 minutes', now() - interval '8 days 5 hours' FROM k
    RETURNING id)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id, CASE WHEN m.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       m.dir, m.sender, 'text', m.body, m.status, now() - make_interval(secs => m.s)
FROM c, (VALUES
    ('INBOUND',  'CUSTOMER', 'Where is your institute located?', 'RECEIVED', 709200),
    ('OUTBOUND', 'AI',       'We are on the 2nd Floor, Sai Plaza, FC Road, Pune. We are open Monday to Saturday, 9 AM to 8 PM.', 'READ', 709193),
    ('INBOUND',  'CUSTOMER', 'Thanks', 'RECEIVED', 708960),
    ('OUTBOUND', 'AI',       'You are welcome, Divya! Message us any time if you have questions about our courses.', 'READ', 708953)
) AS m(dir, sender, body, status, s);

-- ---------- 8. Arjun: replied STOP, opted out ----------
WITH k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, opt_in_status, created_at)
    VALUES (gen_random_uuid(), :'tid', '919000000108', 'Arjun Singh', 'OPTED_OUT', now() - interval '11 days 2 hours')
    RETURNING id, phone_number, name),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, 'CLOSED', true, now() - interval '11 days 1 hour', now() - interval '11 days 1 hour', now() - interval '11 days 2 hours' FROM k
    RETURNING id),
l AS (
    INSERT INTO leads (id, tenant_id, contact_id, name, phone_number, enquiry, source, status, created_at, updated_at)
    SELECT gen_random_uuid(), :'tid', k.id, k.name, k.phone_number, 'Java Full Stack fees', 'WHATSAPP_AI', 'LOST', now() - interval '11 days 2 hours', now() - interval '11 days 1 hour' FROM k)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id, CASE WHEN m.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       m.dir, m.sender, 'text', m.body, m.status, now() - make_interval(secs => m.s)
FROM c, (VALUES
    ('INBOUND',  'CUSTOMER', 'What''s the fee for the full stack course?', 'RECEIVED', 957600),
    ('OUTBOUND', 'AI',       'The Java Full Stack course is ₹15,000 for 3 months. Would you like the batch timings?', 'READ', 957592),
    ('INBOUND',  'CUSTOMER', 'STOP', 'RECEIVED', 954000),
    ('OUTBOUND', 'SYSTEM',   'You have been unsubscribed and will not receive promotional messages. Reply START to subscribe again.', 'DELIVERED', 953995)
) AS m(dir, sender, body, status, s);

-- ---------- manual walk-in lead ----------
INSERT INTO leads (id, tenant_id, name, phone_number, enquiry, source, status, notes, created_at, updated_at)
VALUES (gen_random_uuid(), :'tid', 'Meera Joshi', '919000000150', 'Python course for her son (Class 11)', 'MANUAL', 'CONTACTED',
        'Visited the centre on Saturday. Call back on Monday.', now() - interval '2 days', now() - interval '1 day');

-- ---------- 14 days of short enquiries (fills the activity chart) ----------
WITH qa AS (
    SELECT ARRAY['What are the batch timings?', 'Do you offer online classes?', 'Is there an EMI option?',
                 'Do you give a certificate?', 'When does the next batch start?', 'Is there a demo class?'] AS q,
           ARRAY['Weekday batches run 7–9 PM and weekend batches 10 AM–1 PM.',
                 'Yes, every course is available as live online classes, with recordings of each session.',
                 'Yes, you can pay the fee in two instalments at no extra cost.',
                 'Yes, you receive a course completion certificate after the final project.',
                 'The next batches start on 14 December (weekend) and 15 December (weekday).',
                 'Yes, a free demo class runs every Saturday at 11 AM. Would you like to join?'] AS a),
names AS (
    SELECT d, (ARRAY['Amit Kumar', 'Pooja Reddy', 'Vikram Rao', 'Neha Gupta', 'Rohan Das', 'Kavya Menon', 'Siddharth Jain',
                     'Isha Kapoor', 'Manish Yadav', 'Tanvi Shah', 'Aditya Kulkarni', 'Ritika Bose', 'Nikhil Pandey', 'Shreya Ghosh'])[d + 1] AS name
    FROM generate_series(0, 13) AS d),
k AS (
    INSERT INTO contacts (id, tenant_id, phone_number, name, created_at)
    SELECT gen_random_uuid(), :'tid', '9190000002' || lpad(d::text, 2, '0'), name, now() - make_interval(days => d, hours => 5 + d % 4)
    FROM names
    RETURNING id, created_at),
c AS (
    INSERT INTO conversations (id, tenant_id, contact_id, status, ai_enabled, last_message_at, last_inbound_at, created_at)
    SELECT gen_random_uuid(), :'tid', k.id, CASE WHEN k.created_at > now() - interval '2 days' THEN 'OPEN' ELSE 'CLOSED' END, true,
           k.created_at + interval '10 minutes', k.created_at + interval '9 minutes', k.created_at
    FROM k
    RETURNING id, created_at)
INSERT INTO messages (id, tenant_id, conversation_id, external_message_id, direction, sender_type, message_type, content, delivery_status, created_at)
SELECT gen_random_uuid(), :'tid', c.id,
       CASE WHEN x.dir = 'INBOUND' THEN 'wamid.sample.' || gen_random_uuid() END,
       x.dir, x.sender, 'text',
       CASE WHEN x.dir = 'INBOUND' THEN qa.q[idx.i] ELSE qa.a[idx.i] END,
       CASE WHEN x.dir = 'INBOUND' THEN 'RECEIVED' ELSE 'READ' END,
       c.created_at + make_interval(mins => p * 3, secs => x.o * 8)
FROM c
CROSS JOIN qa
CROSS JOIN LATERAL generate_series(1, 1 + abs(hashtext(c.id::text)) % 3) AS p
CROSS JOIN LATERAL (SELECT 1 + (abs(hashtext(c.id::text)) + p) % 6 AS i) AS idx
CROSS JOIN LATERAL (VALUES ('INBOUND', 'CUSTOMER', 0), ('OUTBOUND', 'AI', 1)) AS x(dir, sender, o);

-- some of those enquiries became leads
INSERT INTO leads (id, tenant_id, contact_id, name, phone_number, enquiry, source, status, created_at, updated_at)
SELECT gen_random_uuid(), :'tid', k.id, k.name, k.phone_number,
       'Asked about ' || (ARRAY['batch timings', 'online classes', 'EMI options', 'certification', 'next batch dates', 'the free demo class'])[1 + abs(hashtext(k.id::text)) % 6],
       'WHATSAPP_AI', (ARRAY['NEW', 'CONTACTED', 'QUALIFIED', 'LOST', 'NEW'])[1 + abs(hashtext(k.phone_number)) % 5],
       k.created_at + interval '5 minutes', k.created_at + interval '5 minutes'
FROM contacts k
WHERE k.tenant_id = :'tid' AND k.phone_number LIKE '9190000002%' AND abs(hashtext(k.phone_number || 'lead')) % 2 = 0;

-- ---------- knowledge base (no embeddings: preview works, AI search needs a reindex with OpenAI) ----------
WITH d AS (
    INSERT INTO knowledge_documents (id, tenant_id, file_name, source_type, storage_key, processing_status, chunk_count, created_at)
    VALUES
        (gen_random_uuid(), :'tid', 'Course fees 2026', 'TEXT', 'sample/fees.txt', 'READY', 2, now() - interval '13 days'),
        (gen_random_uuid(), :'tid', 'Course-Brochure-2026.pdf', 'PDF', 'sample/brochure.pdf', 'READY', 2, now() - interval '13 days'),
        (gen_random_uuid(), :'tid', 'FAQ: What are your batch timings?', 'FAQ', 'sample/faq-timings.txt', 'READY', 1, now() - interval '12 days'),
        (gen_random_uuid(), :'tid', 'FAQ: Do you provide placement assistance?', 'FAQ', 'sample/faq-placement.txt', 'READY', 1, now() - interval '12 days'),
        (gen_random_uuid(), :'tid', 'About us and location', 'TEXT', 'sample/about.txt', 'READY', 1, now() - interval '12 days')
    RETURNING id, storage_key)
INSERT INTO knowledge_chunks (id, tenant_id, document_id, content)
SELECT gen_random_uuid(), :'tid', d.id, ch.content
FROM d JOIN (VALUES
    ('sample/fees.txt', 'Course fees 2026' || E'\n\n' || 'Java Full Stack (3 months): ₹15,000. Covers Core Java, Spring Boot, React, SQL and a live project.' || E'\n' || 'Python & Data Science (4 months): ₹22,000. Covers Python, Pandas, SQL, Power BI and machine learning basics.'),
    ('sample/fees.txt', 'AWS Cloud (2 months): ₹18,000. Covers EC2, S3, IAM, Lambda and certification preparation.' || E'\n' || 'Fees can be paid in two instalments at no extra cost. Payment at the centre by cash, card or UPI.'),
    ('sample/brochure.pdf', 'Demo Coaching Institute has trained over 3,000 students since 2015. Classes are small (maximum 25 students) and every course ends with a real-world project reviewed by industry mentors.'),
    ('sample/brochure.pdf', 'All courses are available in classroom and live online mode. Online students receive recordings of every class. A course completion certificate is awarded after the final project.'),
    ('sample/faq-timings.txt', 'Q: What are your batch timings?' || E'\n' || 'A: Weekday batches run Monday to Friday, 7 PM to 9 PM. Weekend batches run Saturday and Sunday, 10 AM to 1 PM. Next batches start 14 December (weekend) and 15 December (weekday).'),
    ('sample/faq-placement.txt', 'Q: Do you provide placement assistance?' || E'\n' || 'A: Yes. Every course includes resume reviews, mock interviews and referrals to hiring partners. Placement support continues for 6 months after the course.'),
    ('sample/about.txt', 'About us and location' || E'\n\n' || 'Address: 2nd Floor, Sai Plaza, FC Road, Pune 411004. Open Monday to Saturday, 9 AM to 8 PM. A free demo class runs every Saturday at 11 AM.')
) AS ch(key, content) ON ch.key = d.storage_key;

-- ---------- usage for this month, derived from the sample messages ----------
WITH month_start AS (
    SELECT (date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata') AS ts,
           to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS period),
counts AS (
    SELECT count(*) FILTER (WHERE m.sender_type = 'AI') AS ai,
           count(*) FILTER (WHERE m.direction = 'INBOUND') AS inbound,
           count(*) FILTER (WHERE m.direction = 'OUTBOUND') AS outbound
    FROM messages m, month_start ms
    WHERE m.tenant_id = :'tid' AND m.created_at >= ms.ts)
INSERT INTO usage_records (id, tenant_id, metric, quantity, period)
SELECT md5(:'tid' || 'sample-' || v.metric)::uuid, :'tid', v.metric, v.qty, ms.period
FROM counts, month_start ms,
     LATERAL (VALUES ('AI_REPLY', counts.ai), ('AI_TOKENS', counts.ai * 850),
                     ('INBOUND_MESSAGE', counts.inbound), ('OUTBOUND_MESSAGE', counts.outbound)) AS v(metric, qty)
WHERE v.qty > 0;

COMMIT;

SELECT
    (SELECT count(*) FROM conversations WHERE tenant_id = :'tid') AS conversations,
    (SELECT count(*) FROM messages WHERE tenant_id = :'tid') AS messages,
    (SELECT count(*) FROM leads WHERE tenant_id = :'tid') AS leads,
    (SELECT count(*) FROM knowledge_documents WHERE tenant_id = :'tid') AS knowledge_docs;
