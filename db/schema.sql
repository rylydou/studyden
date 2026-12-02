-- Campus Study Spots & Meetup Scheduler: relational schema (CMP_SC 3380, Phase 3)
-- Implements the Phase 2 logical design. Changes from Phase 2 are marked "PHASE 3 CHANGE".
-- Target: MySQL 8.0.16+ (CHECK constraints are enforced from 8.0.16 on).
--
-- Run:  bun run db:reset   (runs this file, then seed.sql, in the Docker MySQL container)

DROP DATABASE IF EXISTS study_spots;
CREATE DATABASE study_spots CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE study_spots;

-- Step 1: regular entity types ------------------------------------------------

CREATE TABLE USER (
  ID          INT          NOT NULL AUTO_INCREMENT,
  -- PHASE 3 CHANGE: NULL for guest accounts (no Discord login). Still UNIQUE;
  -- MySQL allows several NULLs in a UNIQUE column.
  Discord_id  VARCHAR(20)  NULL,
  First_name  VARCHAR(50)  NOT NULL,
  Last_name   VARCHAR(50)  NOT NULL,
  -- PHASE 3 CHANGE: guests get a negative ID (assigned by the app); Discord users
  -- get positive AUTO_INCREMENT IDs. MySQL does not allow a CHECK on an
  -- AUTO_INCREMENT column, so the app enforces "ID < 0 iff Discord_id IS NULL".
  CONSTRAINT USER_PK         PRIMARY KEY (ID),
  CONSTRAINT USER_DISCORD_UK UNIQUE (Discord_id),
  CONSTRAINT USER_DISCORD_CK CHECK (Discord_id REGEXP '^[0-9]{17,20}$')
);

CREATE TABLE COURSE (
  Code  VARCHAR(15)   NOT NULL,
  Name  VARCHAR(100)  NOT NULL,
  CONSTRAINT COURSE_PK      PRIMARY KEY (Code),
  -- <DEPARTMENT> <NUMBER>, e.g. 'CMP_SC 3380' or 'ENGLSH 1000H'
  CONSTRAINT COURSE_CODE_CK CHECK (Code REGEXP '^[A-Z_]+ [0-9]{4}[A-Z]{0,2}$')
);

CREATE TABLE STUDY_SPOT (
  ID           INT          NOT NULL AUTO_INCREMENT,
  X            INT          NOT NULL,  -- map units on static/campus-map.json
  Y            INT          NOT NULL,
  Building     VARCHAR(50)  NOT NULL,
  Room_number  VARCHAR(10)  NULL,      -- NULL for lobbies and outdoor spots
  CONSTRAINT STUDY_SPOT_PK  PRIMARY KEY (ID),
  -- PHASE 3 CHANGE: (X, Y) is a candidate key, so the dependency (X, Y) -> Building
  -- (a point on the map lies in one building) has a superkey on its left side (3NF).
  CONSTRAINT STUDY_SPOT_XY_UK UNIQUE (X, Y),
  CONSTRAINT STUDY_SPOT_XY_CK CHECK (X BETWEEN 0 AND 3750 AND Y BETWEEN 0 AND 3500)
);

-- Step 4 (1:N AT) is folded into MEETUP as the Spot_ID foreign key.
CREATE TABLE MEETUP (
  ID       INT           NOT NULL AUTO_INCREMENT,
  Date     DATE          NOT NULL,
  Time     TIME          NOT NULL,
  Note     VARCHAR(255)  NULL,
  Spot_ID  INT           NOT NULL,  -- total participation in AT
  CONSTRAINT MEETUP_PK      PRIMARY KEY (ID),
  CONSTRAINT MEETUP_SPOT_FK FOREIGN KEY (Spot_ID) REFERENCES STUDY_SPOT (ID)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Step 2: weak entity type (owners: STUDY_SPOT via REPORTED_FOR, USER via REPORTED_BY)

CREATE TABLE CROWD_REPORT (
  Spot_ID       INT           NOT NULL,
  User_ID       INT           NOT NULL,
  Timestamp     DATETIME      NOT NULL,  -- set by the system (America/Chicago time)
  Num_of_seats  SMALLINT      NULL,
  Noise_level   TINYINT       NULL,      -- 1 = quiet, 2 = average, 3 = loud
  Is_busy       BOOLEAN       NULL,
  Photo_url     VARCHAR(500)  NULL,
  CONSTRAINT CROWD_REPORT_PK      PRIMARY KEY (Spot_ID, User_ID, Timestamp),
  CONSTRAINT CROWD_REPORT_SPOT_FK FOREIGN KEY (Spot_ID) REFERENCES STUDY_SPOT (ID)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT CROWD_REPORT_USER_FK FOREIGN KEY (User_ID) REFERENCES USER (ID)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT CROWD_REPORT_SEATS_CK CHECK (Num_of_seats >= 0),
  CONSTRAINT CROWD_REPORT_NOISE_CK CHECK (Noise_level IN (1, 2, 3)),
  -- Phase 2 listed this as app-enforced; MySQL can also enforce it.
  CONSTRAINT CROWD_REPORT_NONEMPTY_CK CHECK (
    Num_of_seats IS NOT NULL OR Noise_level IS NOT NULL
    OR Is_busy IS NOT NULL OR Photo_url IS NOT NULL)
);

-- Step 5: binary M:N relationship types ---------------------------------------

CREATE TABLE ATTENDING (
  User_ID    INT NOT NULL,
  Meetup_ID  INT NOT NULL,
  CONSTRAINT ATTENDING_PK        PRIMARY KEY (User_ID, Meetup_ID),
  CONSTRAINT ATTENDING_USER_FK   FOREIGN KEY (User_ID) REFERENCES USER (ID)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT ATTENDING_MEETUP_FK FOREIGN KEY (Meetup_ID) REFERENCES MEETUP (ID)
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE INTERESTED_IN (
  User_ID      INT                        NOT NULL,
  Course_code  VARCHAR(15)                NOT NULL,
  Type         ENUM('student', 'tutor')   NOT NULL,
  CONSTRAINT INTERESTED_IN_PK        PRIMARY KEY (User_ID, Course_code),
  CONSTRAINT INTERESTED_IN_USER_FK   FOREIGN KEY (User_ID) REFERENCES USER (ID)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT INTERESTED_IN_COURSE_FK FOREIGN KEY (Course_code) REFERENCES COURSE (Code)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE SUBJECTS (
  Meetup_ID    INT          NOT NULL,
  Course_code  VARCHAR(15)  NOT NULL,
  CONSTRAINT SUBJECTS_PK        PRIMARY KEY (Meetup_ID, Course_code),
  CONSTRAINT SUBJECTS_MEETUP_FK FOREIGN KEY (Meetup_ID) REFERENCES MEETUP (ID)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT SUBJECTS_COURSE_FK FOREIGN KEY (Course_code) REFERENCES COURSE (Code)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Step 6: multivalued attribute -----------------------------------------------

CREATE TABLE STUDY_SPOT_AMENITY (
  Spot_ID  INT NOT NULL,
  Amenity  ENUM('Charging', 'TV', 'Whiteboard', 'Natural Light', 'Lab Equipment') NOT NULL,
  CONSTRAINT STUDY_SPOT_AMENITY_PK      PRIMARY KEY (Spot_ID, Amenity),
  CONSTRAINT STUDY_SPOT_AMENITY_SPOT_FK FOREIGN KEY (Spot_ID) REFERENCES STUDY_SPOT (ID)
    ON DELETE CASCADE ON UPDATE CASCADE
);

-- Steps 3 and 7: no 1:1 or n-ary relationship types.

-- Derived attributes of STUDY_SPOT (Phase 2, section 2.4) -----------------------
-- Computed from reports in the last 30 days, never stored. NOW() uses the session
-- time zone, which the app sets to America/Chicago.

CREATE VIEW STUDY_SPOT_SUMMARY AS
SELECT S.ID                       AS Spot_ID,
       COUNT(R.Spot_ID)           AS Recent_reports,
       AVG(R.Noise_level)         AS Avg_noise_level,
       AVG(R.Is_busy) * 100       AS Avg_busyness,      -- percent of reports marked busy
       (SELECT R2.Num_of_seats
          FROM CROWD_REPORT AS R2
         WHERE R2.Spot_ID = S.ID AND R2.Num_of_seats IS NOT NULL
           AND R2.Timestamp >= NOW() - INTERVAL 30 DAY
         ORDER BY R2.Timestamp DESC
         LIMIT 1)                 AS Num_of_seats,
       (SELECT R3.Photo_url
          FROM CROWD_REPORT AS R3
         WHERE R3.Spot_ID = S.ID AND R3.Photo_url IS NOT NULL
           AND R3.Timestamp >= NOW() - INTERVAL 30 DAY
         ORDER BY R3.Timestamp DESC
         LIMIT 1)                 AS Photo_url,
       MAX(R.Timestamp)           AS Last_report
  FROM STUDY_SPOT AS S
  LEFT JOIN CROWD_REPORT AS R
    ON R.Spot_ID = S.ID AND R.Timestamp >= NOW() - INTERVAL 30 DAY
 GROUP BY S.ID;
