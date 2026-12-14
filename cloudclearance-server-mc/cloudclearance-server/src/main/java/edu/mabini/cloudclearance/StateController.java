package edu.mabini.cloudclearance;

import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * CloudClearance MC - live data (quick version).
 *
 * The whole system's data (students, payments, receipts, clearances, signatories, settings)
 * is saved as one JSON record in the Supabase table "app_state". Every computer that opens the
 * pages from this server reads and saves the same record, so the data is shared live.
 *
 *   GET  /api/state          -> {"version": 5, "data": {...}}   (data is null before the first save)
 *   GET  /api/state/version  -> {"version": 5}                  (checked every 3 seconds by each page)
 *   PUT  /api/state          <- the whole data as JSON           -> {"version": 6}
 */
@RestController
@RequestMapping("/api/state")
@CrossOrigin(origins = "*")
public class StateController {

    private final JdbcTemplate db;

    public StateController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public String getState() {
        List<String> rows = db.query(
            "select json_build_object('version', version, 'data', data)::text from app_state where id = 'main'",
            (rs, rowNum) -> rs.getString(1));
        return rows.isEmpty() ? "{\"version\":0,\"data\":null}" : rows.get(0);
    }

    @GetMapping(value = "/version", produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Long> getVersion() {
        List<Long> rows = db.query(
            "select version from app_state where id = 'main'",
            (rs, rowNum) -> rs.getLong(1));
        return Map.of("version", rows.isEmpty() ? 0L : rows.get(0));
    }

    @PutMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Long> saveState(@RequestBody String body) {
        Long version = db.queryForObject(
            "insert into app_state (id, data, version, updated_at) values ('main', ?::jsonb, 1, now()) "
                + "on conflict (id) do update set data = excluded.data, version = app_state.version + 1, updated_at = now() "
                + "returning version",
            Long.class, body);
        return Map.of("version", version == null ? 0L : version);
    }
}