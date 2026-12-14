CREATE TABLE facilities (id TEXT PRIMARY KEY, data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE aircraft (id TEXT PRIMARY KEY, data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE cases (id TEXT PRIMARY KEY, data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE requests (id TEXT PRIMARY KEY, caseId TEXT NOT NULL REFERENCES cases(id), kind TEXT NOT NULL, resource TEXT NOT NULL, destination TEXT NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX one_confirmed_resource ON requests(kind,resource) WHERE status='Accepted';
--> statement-breakpoint
CREATE UNIQUE INDEX one_confirmed_kind_per_case ON requests(caseId,kind) WHERE status='Accepted';
