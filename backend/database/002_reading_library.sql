
-- =========================================
-- ENGLISH UP
-- READING LIBRARY DATABASE MIGRATION
-- =========================================

CREATE TABLE IF NOT EXISTS reading_library_books (
    id BIGSERIAL PRIMARY KEY,

    title VARCHAR(200) NOT NULL,
    author VARCHAR(200),

    level VARCHAR(50) NOT NULL DEFAULT 'beginner',
    category VARCHAR(150),

    book_type VARCHAR(30) NOT NULL DEFAULT 'pdf'
        CHECK (
            book_type IN ('pdf', 'ebook', 'audio', 'complete')
        ),

    pages INTEGER
        CHECK (pages IS NULL OR pages >= 0),

    description TEXT,
    content TEXT,

    audio_url TEXT,

    cover_key TEXT,
    pdf_key TEXT,
    audio_key TEXT,

    cover_name VARCHAR(255),
    pdf_name VARCHAR(255),
    audio_name VARCHAR(255),

    access_type VARCHAR(30) NOT NULL DEFAULT 'free'
        CHECK (
            access_type IN ('free', 'subscription')
        ),

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (
            status IN ('active', 'draft', 'archived')
        ),

    created_by BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =========================================
-- READING BOOK QUESTIONS
-- =========================================

CREATE TABLE IF NOT EXISTS reading_library_questions (
    id BIGSERIAL PRIMARY KEY,

    book_id BIGINT NOT NULL
        REFERENCES reading_library_books(id)
        ON DELETE CASCADE,

    question TEXT NOT NULL,

    options JSONB NOT NULL DEFAULT '{}'::jsonb,

    correct_answer VARCHAR(10) NOT NULL,

    points NUMERIC(6,2) NOT NULL DEFAULT 1
        CHECK (points > 0),

    explanation TEXT,

    question_order INTEGER NOT NULL DEFAULT 1
        CHECK (question_order > 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(book_id, question_order)
);


-- =========================================
-- INDEXES
-- =========================================

CREATE INDEX IF NOT EXISTS idx_reading_library_books_level
ON reading_library_books(level);

CREATE INDEX IF NOT EXISTS idx_reading_library_books_status
ON reading_library_books(status);

CREATE INDEX IF NOT EXISTS idx_reading_library_books_type
ON reading_library_books(book_type);

CREATE INDEX IF NOT EXISTS idx_reading_library_books_created
ON reading_library_books(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reading_library_questions_book
ON reading_library_questions(book_id);


-- =========================================
-- UPDATED_AT TRIGGERS
-- =========================================

DROP TRIGGER IF EXISTS reading_library_books_updated_at
ON reading_library_books;

CREATE TRIGGER reading_library_books_updated_at
BEFORE UPDATE ON reading_library_books
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();


DROP TRIGGER IF EXISTS reading_library_questions_updated_at
ON reading_library_questions;

CREATE TRIGGER reading_library_questions_updated_at
BEFORE UPDATE ON reading_library_questions
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();


-- =========================================
-- END
-- =========================================
