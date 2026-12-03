"use strict";

// =========================================
// DOM ELEMENTS
// =========================================

const sqlInput = document.getElementById("sqlInput");
const sqlOutput = document.getElementById("sqlOutput");

const indentSize = document.getElementById("indentSize");
const keywordCase = document.getElementById("keywordCase");
const sqlDialect = document.getElementById("sqlDialect");

const formatBtn = document.getElementById("formatBtn");
const validateBtn = document.getElementById("validateBtn");
const minifyBtn = document.getElementById("minifyBtn");

const clearBtn = document.getElementById("clearBtn");
const copyBtn = document.getElementById("copyBtn");
const downloadBtn = document.getElementById("downloadBtn");

const sqlStatus = document.getElementById("sqlStatus");
const statusMessage = document.getElementById("statusMessage");

const sqlError = document.getElementById("sqlError");
const errorMessage = document.getElementById("errorMessage");

// =========================================
// STATUS AND ERROR HANDLING
// =========================================

function showStatus(message, type = "info") {
  sqlStatus.className = "sql-status";

  if (type) {
    sqlStatus.classList.add(`is-${type}`);
  }

  statusMessage.textContent = message;
}

function showError(message) {
  errorMessage.textContent = message;
  sqlError.hidden = false;

  showStatus("SQL processing failed.", "error");
}

function hideError() {
  sqlError.hidden = true;
  errorMessage.textContent = "";
}

// =========================================
// BUTTON FEEDBACK
// =========================================

const feedbackTimers = new Map();

function showButtonFeedback(button, message, type = "success") {
  if (!button) return;

  const previousTimer = feedbackTimers.get(button);

  if (previousTimer) {
    clearTimeout(previousTimer);
  }

  if (!button.dataset.originalText) {
    button.dataset.originalText = button.textContent;
  }

  button.classList.remove("is-success", "is-error");
  button.classList.add(`is-${type}`);

  button.textContent = message;

  const timer = setTimeout(() => {
    button.classList.remove("is-success", "is-error");
    button.textContent = button.dataset.originalText;

    feedbackTimers.delete(button);
  }, 1800);

  feedbackTimers.set(button, timer);
}

// =========================================
// SQL FORMATTER LIBRARY
// =========================================

function getFormatter() {
  if (
    typeof window.sqlFormatter === "undefined" ||
    typeof window.sqlFormatter.format !== "function"
  ) {
    throw new Error(
      "The SQL formatting library could not be loaded. Please check your internet connection and reload the page.",
    );
  }

  return window.sqlFormatter;
}

function getFormatterOptions() {
  const selectedIndent = indentSize.value;

  return {
    language: sqlDialect.value,
    tabWidth: selectedIndent === "tab" ? 1 : Number(selectedIndent) || 2,
    useTabs: selectedIndent === "tab",
    keywordCase: keywordCase.value,
    linesBetweenQueries: 1,
  };
}

// =========================================
// SQL STRUCTURE VALIDATION
// =========================================

function validateSQL(sql) {
  const stack = [];

  let quote = null;
  let quoteStart = 0;

  let inLineComment = false;
  let inBlockComment = false;
  let blockCommentStart = 0;

  let dollarTag = null;
  let dollarStart = 0;

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const next = sql[i + 1];

    // Dollar-quoted PostgreSQL strings
    if (dollarTag) {
      if (sql.startsWith(dollarTag, i)) {
        i += dollarTag.length - 1;
        dollarTag = null;
      }

      continue;
    }

    // Line comments
    if (inLineComment) {
      if (char === "\n") {
        inLineComment = false;
      }

      continue;
    }

    // Block comments
    if (inBlockComment) {
      if (char === "*" && next === "/") {
        inBlockComment = false;
        i++;
      }

      continue;
    }

    // Quoted strings and identifiers
    if (quote) {
      if (char === "\\") {
        i++;
        continue;
      }

      if (char === quote) {
        // SQL escaped quote: '' or "" or ``
        if (next === quote && quote !== "]") {
          i++;
          continue;
        }

        quote = null;
      }

      continue;
    }

    // Start line comments
    if (
      (char === "-" && next === "-") ||
      (char === "#" && sqlDialect.value === "mysql")
    ) {
      inLineComment = true;

      if (char === "-") {
        i++;
      }

      continue;
    }

    // Start block comments
    if (char === "/" && next === "*") {
      inBlockComment = true;
      blockCommentStart = i + 1;
      i++;
      continue;
    }

    // PostgreSQL dollar-quoted strings
    if (char === "$" && sqlDialect.value === "postgresql") {
      const match = sql.slice(i).match(/^\$[a-zA-Z_][a-zA-Z0-9_]*\$|^\$\$/);

      if (match) {
        dollarTag = match[0];
        dollarStart = i + 1;
        i += dollarTag.length - 1;
        continue;
      }
    }

    // Start quoted strings or identifiers
    if (char === "'" || char === '"' || char === "`") {
      quote = char;
      quoteStart = i + 1;
      continue;
    }

    // SQL Server bracket identifiers
    if (char === "[" && sqlDialect.value === "transactsql") {
      quote = "]";
      quoteStart = i + 1;
      continue;
    }

    if (char === "]" && sqlDialect.value === "transactsql") {
      return {
        valid: false,
        message: `Unexpected closing bracket at position ${i + 1}.`,
      };
    }

    // Opening parentheses
    if (char === "(") {
      stack.push({
        character: char,
        position: i,
      });

      continue;
    }

    // Closing parentheses
    if (char === ")") {
      if (stack.length === 0) {
        return {
          valid: false,
          message: `Unexpected closing parenthesis at position ${i + 1}.`,
        };
      }

      stack.pop();
    }
  }

  // Check unfinished comments
  if (inBlockComment) {
    return {
      valid: false,
      message: `Unterminated SQL comment starting near position ${blockCommentStart}.`,
    };
  }

  // Check unfinished quotes
  if (quote) {
    return {
      valid: false,
      message: `Unterminated quoted string or identifier starting at position ${quoteStart}.`,
    };
  }

  // Check unfinished dollar-quoted strings
  if (dollarTag) {
    return {
      valid: false,
      message: `Unterminated PostgreSQL dollar-quoted string starting at position ${dollarStart}.`,
    };
  }

  // Check parentheses
  if (stack.length > 0) {
    return {
      valid: false,
      message: `Missing closing parenthesis for the opening parenthesis at position ${stack[stack.length - 1].position + 1}.`,
    };
  }

  return {
    valid: true,
    message:
      "SQL structure looks valid. This is a basic structural check, not full database syntax validation.",
  };
}

// =========================================
// SQL MINIFIER
// =========================================

function minifySQL(sql) {
  let result = "";

  let quote = null;
  let inLineComment = false;
  let inBlockComment = false;
  let dollarTag = null;

  let pendingSpace = false;

  // Common SQL function names that should stay attached to "(".
  const sqlFunctions = new Set([
    "COUNT",
    "SUM",
    "AVG",
    "MIN",
    "MAX",
    "COALESCE",
    "NULLIF",
    "CAST",
    "CONVERT",
    "LOWER",
    "UPPER",
    "TRIM",
    "LTRIM",
    "RTRIM",
    "SUBSTRING",
    "SUBSTR",
    "LENGTH",
    "CHAR_LENGTH",
    "CONCAT",
    "REPLACE",
    "ROUND",
    "ABS",
    "NOW",
    "CURRENT_DATE",
    "CURRENT_TIME",
    "CURRENT_TIMESTAMP",
    "DATE",
    "TIME",
    "ROW_NUMBER",
    "RANK",
    "DENSE_RANK",
    "LEAD",
    "LAG",
    "FIRST_VALUE",
    "LAST_VALUE",
    "JSON_EXTRACT",
    "JSON_VALUE",
    "ARRAY_AGG",
    "DECIMAL",
    "NUMERIC",
    "VARCHAR",
    "NVARCHAR",
    "CHAR",
    "NCHAR",
    "VARBINARY",
    "BINARY",
    "INTEGER",
    "BIGINT",
    "SMALLINT",
    "FLOAT",
    "REAL",
  ]);

  function addPendingSpace() {
    if (pendingSpace && result && !/\s$/.test(result)) {
      result += " ";
    }

    pendingSpace = false;
  }

  function addOperator(operator) {
    result = result.replace(/\s+$/, "");

    const unaryOperators = ["+", "-", "~"];
    const previousChar = result.slice(-1);

    const isUnary =
      unaryOperators.includes(operator) &&
      (!previousChar || /[=<>!,(;+\-*/%]$/.test(previousChar));

    if (isUnary) {
      result += operator;
    } else {
      result += ` ${operator} `;
    }

    pendingSpace = false;
  }

  function getPreviousWord() {
    const match = result.match(/([a-zA-Z_][a-zA-Z0-9_$]*)$/);
    return match ? match[1].toUpperCase() : "";
  }

  const operators = [
    "!~*",
    "->>",
    "#>>",
    "<=",
    ">=",
    "!=",
    "<>",
    "->",
    "#>",
    "||",
    "&&",
    "!~",
    "~*",
    "=",
    "<",
    ">",
    "+",
    "-",
    "*",
    "/",
    "%",
    "^",
    "&",
    "|",
  ];

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const next = sql[i + 1];

    // Preserve PostgreSQL dollar-quoted strings.
    if (dollarTag) {
      if (sql.startsWith(dollarTag, i)) {
        result += dollarTag;
        i += dollarTag.length - 1;
        dollarTag = null;
      } else {
        result += char;
      }

      continue;
    }

    // Preserve line comments and their line endings.
    if (inLineComment) {
      result += char;

      if (char === "\n") {
        inLineComment = false;
      }

      continue;
    }

    // Preserve block comments.
    if (inBlockComment) {
      result += char;

      if (char === "*" && next === "/") {
        result += "/";
        i++;
        inBlockComment = false;
        pendingSpace = true;
      }

      continue;
    }

    // Preserve quoted strings and identifiers.
    if (quote) {
      result += char;

      if (char === "\\" && next) {
        result += next;
        i++;
        continue;
      }

      if (char === quote) {
        if (next === quote && quote !== "]") {
          result += next;
          i++;
          continue;
        }

        quote = null;
      }

      continue;
    }

    // Start line comments.
    if (
      (char === "-" && next === "-") ||
      (char === "#" && sqlDialect.value === "mysql")
    ) {
      addPendingSpace();

      result += char;

      if (char === "-") {
        result += next;
        i++;
      }

      inLineComment = true;
      continue;
    }

    // Start block comments.
    if (char === "/" && next === "*") {
      addPendingSpace();
      result += "/*";
      i++;
      inBlockComment = true;
      continue;
    }

    // PostgreSQL dollar-quoted strings.
    if (char === "$" && sqlDialect.value === "postgresql") {
      const match = sql.slice(i).match(/^\$[a-zA-Z_][a-zA-Z0-9_]*\$|^\$\$/);

      if (match) {
        addPendingSpace();
        dollarTag = match[0];
        result += dollarTag;
        i += dollarTag.length - 1;
        continue;
      }
    }

    // Start quoted strings or identifiers.
    if (char === "'" || char === '"' || char === "`") {
      addPendingSpace();
      quote = char;
      result += char;
      continue;
    }

    // SQL Server bracket identifiers.
    if (char === "[" && sqlDialect.value === "transactsql") {
      addPendingSpace();
      quote = "]";
      result += char;
      continue;
    }

    // Collapse whitespace.
    if (/\s/.test(char)) {
      pendingSpace = true;
      continue;
    }

    // Commas: exactly one space after each comma.
    if (char === ",") {
      result = result.replace(/\s+$/, "");
      result += ",";
      pendingSpace = true;
      continue;
    }

    // Opening parentheses.
    if (char === "(") {
      const previousWord = getPreviousWord();

      if (
        result &&
        !/\s$/.test(result) &&
        !/[.(]$/.test(result) &&
        !sqlFunctions.has(previousWord)
      ) {
        result += " ";
      } else {
        addPendingSpace();
      }

      result += char;
      pendingSpace = false;
      continue;
    }
    // Closing parentheses.
    if (char === ")") {
      result = result.replace(/\s+$/, "");
      pendingSpace = false;
      result += char;
      continue;
    }

    // Dots and semicolons.
    if (char === "." || char === ";") {
      result = result.replace(/\s+$/, "");
      pendingSpace = char === ";";
      result += char;
      continue;
    }

    // PostgreSQL cast operator: keep :: together.
    if (char === ":" && next === ":") {
      result = result.replace(/\s+$/, "");
      result += "::";
      i++;
      pendingSpace = false;
      continue;
    }

    // Recognize multi-character and single-character operators.
    const operator = operators.find((op) => sql.startsWith(op, i));

    if (operator) {
      // Detect a negative number after a binary operator or opening delimiter.
      const previousChar = result.trimEnd().slice(-1);

      const isNegativeNumber =
        operator === "-" &&
        /[0-9]/.test(next || "") &&
        (!previousChar || /[=<>!,(;+\-*/%]$/.test(previousChar));

      if (isNegativeNumber) {
        result = result.trimEnd() + " -";
        pendingSpace = false;
      } else {
        addOperator(operator);
      }

      i += operator.length - 1;
      continue;
    }

    // Add normal SQL tokens.
    addPendingSpace();
    result += char;
  }

  return result.trim();
}

// =========================================
// FORMAT BUTTON
// =========================================

formatBtn.addEventListener("click", () => {
  hideError();

  const sql = sqlInput.value;

  if (!sql.trim()) {
    showError("Please enter SQL code before formatting.");
    return;
  }

  const validation = validateSQL(sql);

  if (!validation.valid) {
    showError(validation.message);
    return;
  }

  try {
    const formatter = getFormatter();

    const formatted = formatter.format(sql, getFormatterOptions());

    sqlOutput.value = formatted;

    showStatus("SQL formatted successfully.", "success");
  } catch (error) {
    showError(
      error.message ||
        "Unable to format SQL. Please check your query and selected SQL dialect.",
    );
  }
});

// =========================================
// MINIFY BUTTON
// =========================================

minifyBtn.addEventListener("click", () => {
  hideError();

  const sql = sqlInput.value;

  if (!sql.trim()) {
    showError("Please enter SQL code before minifying.");
    return;
  }

  const validation = validateSQL(sql);

  if (!validation.valid) {
    showError(validation.message);
    return;
  }

  try {
    const minified = minifySQL(sql);

    if (!minified) {
      showError("Unable to minify the SQL query.");
      return;
    }

    sqlOutput.value = minified;

    showStatus("SQL minified successfully.", "success");
    showButtonFeedback(minifyBtn, "Minified!", "success");
  } catch (error) {
    showError("Unable to minify SQL. Please check your query.");
  }
});

// =========================================
// VALIDATE BUTTON
// =========================================

validateBtn.addEventListener("click", () => {
  hideError();

  const sql = sqlInput.value;

  if (!sql.trim()) {
    showError("Please enter SQL code before validating.");
    return;
  }

  const validation = validateSQL(sql);

  if (validation.valid) {
    try {
      // Also check that the selected dialect can process the query.
      getFormatter().format(sql, getFormatterOptions());

      showStatus(validation.message, "success");
      showButtonFeedback(validateBtn, "Valid!", "success");
    } catch (error) {
      showError(
        "The query could not be processed using the selected SQL dialect. Check your SQL dialect and query.",
      );
    }
  } else {
    showError(validation.message);
  }
});

// =========================================
// CLEAR BUTTON
// =========================================

clearBtn.addEventListener("click", () => {
  sqlInput.value = "";
  sqlOutput.value = "";

  hideError();

  showStatus("SQL editor cleared.", "info");
  showButtonFeedback(clearBtn, "Cleared!", "success");

  sqlInput.focus();
});

// =========================================
// COPY BUTTON
// =========================================

copyBtn.addEventListener("click", async () => {
  hideError();

  const output = sqlOutput.value;

  if (!output.trim()) {
    showError("There is no formatted SQL to copy.");
    return;
  }

  try {
    if (!navigator.clipboard || !window.isSecureContext) {
      throw new Error("Clipboard access is unavailable.");
    }

    await navigator.clipboard.writeText(output);

    showStatus("SQL copied to clipboard successfully.", "success");
    showButtonFeedback(copyBtn, "Copied!", "success");
  } catch (error) {
    showError(
      "Unable to copy SQL. Please check your browser clipboard permissions or use a secure connection.",
    );
  }
});

// =========================================
// DOWNLOAD BUTTON
// =========================================

downloadBtn.addEventListener("click", () => {
  hideError();

  const output = sqlOutput.value;

  if (!output.trim()) {
    showError("There is no SQL available to download.");
    return;
  }

  let url;

  try {
    const blob = new Blob([output], {
      type: "text/plain;charset=utf-8",
    });

    url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = "formatted.sql";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showStatus("SQL file downloaded successfully.", "success");
    showButtonFeedback(downloadBtn, "Downloaded!", "success");
  } catch (error) {
    showError("Unable to download the SQL file.");
  } finally {
    if (url) {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
});

// =========================================
// INPUT CHANGE HANDLING
// =========================================

sqlInput.addEventListener("input", () => {
  hideError();
  showStatus("SQL input updated. Ready to process.", "info");
});

sqlDialect.addEventListener("change", () => {
  hideError();
  showStatus("SQL dialect changed. Ready to process.", "info");
});

// =========================================
// INITIAL STATUS
// =========================================

if (typeof window.sqlFormatter === "undefined") {
  showStatus(
    "SQL formatting library is loading or unavailable. Check your internet connection.",
    "error",
  );
} else {
  showStatus("Ready to format SQL.", "info");
}
