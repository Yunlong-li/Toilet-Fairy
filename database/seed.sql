USE toilet_fairy;

INSERT INTO users (id, email, password_hash, display_name)
VALUES
  (
    1,
    'demo@toiletfairy.local',
    '$2b$12$oSfMlmDPYLIzhoLaNW/x0eDT6YSskXenw68w30QYgv0ydIPI5/be2',
    '演示用户'
  )
ON DUPLICATE KEY UPDATE
  display_name = VALUES(display_name);

INSERT INTO bowel_records
  (id, user_id, started_at, ended_at, duration_ms, amount, shape, color, comfort, urgency, notes)
VALUES
  (1, 1, NOW(3) - INTERVAL 6 DAY, NOW(3) - INTERVAL 6 DAY + INTERVAL 6 MINUTE, 360000, '适中', '4 光滑柔软', '棕色', 5, 2, '状态不错'),
  (2, 1, NOW(3) - INTERVAL 4 DAY, NOW(3) - INTERVAL 4 DAY + INTERVAL 8 MINUTE, 480000, '很多', '3 裂纹香肠', '浅棕', 4, 3, '早餐后'),
  (3, 1, NOW(3) - INTERVAL 2 DAY, NOW(3) - INTERVAL 2 DAY + INTERVAL 12 MINUTE, 720000, '适中', '5 软块状', '棕色', 3, 4, '时间偏久'),
  (4, 1, NOW(3) - INTERVAL 1 DAY, NOW(3) - INTERVAL 1 DAY + INTERVAL 5 MINUTE, 300000, '少量', '4 光滑柔软', '深棕', 5, 1, '很顺畅')
ON DUPLICATE KEY UPDATE
  started_at = VALUES(started_at),
  ended_at = VALUES(ended_at),
  duration_ms = VALUES(duration_ms),
  amount = VALUES(amount),
  shape = VALUES(shape),
  color = VALUES(color),
  comfort = VALUES(comfort),
  urgency = VALUES(urgency),
  notes = VALUES(notes);
