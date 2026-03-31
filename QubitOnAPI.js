/**
 * QubitOn API — ServiceNow Script Include
 *
 * Native server-side integration with the QubitOn API for ServiceNow.
 * 41 methods covering address validation, tax ID verification, bank account
 * validation, sanctions screening, ESG scoring, risk assessment, and more.
 *
 * Base URL: https://api.qubiton.com
 * Auth:     apikey request header (stored in system properties)
 *
 * Setup:
 *   1. Create system property "x_qubiton.api_key" with your API key.
 *   2. Register this as Script Include "QubitOnAPI" (client-callable if needed).
 *
 * @class QubitOnAPI
 * @extends AbstractAjaxProcessor
 * @version 2.0.0
 * @see https://www.qubiton.com/docs
 */
var QubitOnAPI = Class.create();
QubitOnAPI.prototype = Object.extendsObject(AbstractAjaxProcessor, {

    BASE_URL: 'https://api.qubiton.com',
    API_KEY_PROPERTY: 'x_qubiton.api_key',

    /**
     * Initialize and retrieve the API key from system properties.
     */
    initialize: function() {
        AbstractAjaxProcessor.prototype.initialize.apply(this, arguments);
        this.apiKey = gs.getProperty(this.API_KEY_PROPERTY, '');
        if (!this.apiKey) {
            gs.error('QubitOnAPI: API key not configured. Set system property "' +
                this.API_KEY_PROPERTY + '".');
        }
    },

    // =========================================================================
    // Core HTTP helpers
    // =========================================================================

    /**
     * Send a POST request to the QubitOn API.
     *
     * @param {string} endpoint - API path (e.g. "/api/address/validate").
     * @param {object} payload  - Request body as a JavaScript object.
     * @returns {object} Parsed JSON response or error object.
     */
    _post: function(endpoint, payload) {
        if (!this.apiKey) {
            return { error: true, message: 'API key is not configured.' };
        }

        var rest = new sn_ws.RESTMessageV2();
        rest.setEndpoint(this.BASE_URL + endpoint);
        rest.setHttpMethod('POST');
        rest.setRequestHeader('apikey', this.apiKey);
        rest.setRequestHeader('Content-Type', 'application/json');
        rest.setRequestHeader('Accept', 'application/json');
        rest.setRequestBody(JSON.stringify(payload));
        rest.setHttpTimeout(30000);

        try {
            var response = rest.execute();
            var statusCode = response.getStatusCode();
            var body = response.getBody();

            if (statusCode >= 200 && statusCode < 300) {
                try {
                    return JSON.parse(body);
                } catch (parseErr) {
                    gs.error('QubitOnAPI: Invalid JSON from ' + endpoint +
                        ' (HTTP ' + statusCode + ')');
                    return { error: true, statusCode: statusCode, message: 'Invalid JSON response from API.' };
                }
            }

            // Rate limited — log with Retry-After if present
            if (statusCode == 429) {
                gs.warn('QubitOnAPI: Rate limited on ' + endpoint +
                    '. Consider reducing call frequency or upgrading your plan.');
            }

            gs.error('QubitOnAPI: HTTP ' + statusCode + ' from ' + endpoint +
                ' — ' + body);
            return { error: true, statusCode: statusCode, message: body };
        } catch (ex) {
            gs.error('QubitOnAPI: Exception calling ' + endpoint + ' — ' +
                ex.getMessage());
            return { error: true, message: ex.getMessage() };
        }
    },

    /**
     * Send a GET request to the QubitOn API.
     *
     * @param {string} endpoint - API path with query params.
     * @returns {object} Parsed JSON response or error object.
     */
    _get: function(endpoint) {
        if (!this.apiKey) {
            return { error: true, message: 'API key is not configured.' };
        }

        var rest = new sn_ws.RESTMessageV2();
        rest.setEndpoint(this.BASE_URL + endpoint);
        rest.setHttpMethod('GET');
        rest.setRequestHeader('apikey', this.apiKey);
        rest.setRequestHeader('Accept', 'application/json');
        rest.setHttpTimeout(30000);

        try {
            var response = rest.execute();
            var statusCode = response.getStatusCode();
            var body = response.getBody();

            if (statusCode >= 200 && statusCode < 300) {
                try {
                    return JSON.parse(body);
                } catch (parseErr) {
                    gs.error('QubitOnAPI: Invalid JSON from ' + endpoint +
                        ' (HTTP ' + statusCode + ')');
                    return { error: true, statusCode: statusCode, message: 'Invalid JSON response from API.' };
                }
            }

            if (statusCode == 429) {
                gs.warn('QubitOnAPI: Rate limited on ' + endpoint +
                    '. Consider reducing call frequency or upgrading your plan.');
            }

            gs.error('QubitOnAPI: HTTP ' + statusCode + ' from ' + endpoint +
                ' — ' + body);
            return { error: true, statusCode: statusCode, message: body };
        } catch (ex) {
            gs.error('QubitOnAPI: Exception calling ' + endpoint + ' — ' +
                ex.getMessage());
            return { error: true, message: ex.getMessage() };
        }
    },

    /**
     * Build a payload from params, only including non-empty values.
     * @param {object} fields - Key-value pairs to include.
     * @returns {object} Cleaned payload.
     */
    _buildPayload: function(fields) {
        var payload = {};
        for (var key in fields) {
            if (fields.hasOwnProperty(key) && fields[key] !== undefined &&
                fields[key] !== null && fields[key] !== '') {
                payload[key] = fields[key];
            }
        }
        return payload;
    },

    // =========================================================================
    // VALIDATION — Address, Tax, Bank, Email, Phone (14 methods)
    // =========================================================================

    /**
     * Validate a physical address across 249 countries.
     * POST /api/address/validate
     *
     * @param {object} params
     * @param {string} params.addressLine1 - Street address (required).
     * @param {string} params.city         - City (required).
     * @param {string} params.country      - ISO 3166-1 alpha-2 country code (required).
     * @param {string} [params.addressLine2] - Additional address line.
     * @param {string} [params.state]        - State or province code.
     * @param {string} [params.postalCode]   - ZIP / postal code.
     * @param {string} [params.companyName]  - Company name for business addresses.
     * @param {string} [params.nameFull]     - Full name of addressee.
     * @returns {object} Standardized address with confidence score.
     */
    validateAddress: function(params) {
        if (!params.addressLine1 || !params.city || !params.country) {
            return { error: true, message: 'addressLine1, city, and country are required.' };
        }
        return this._post('/api/address/validate', this._buildPayload({
            addressLine1: params.addressLine1,
            addressLine2: params.addressLine2,
            city: params.city,
            state: params.state,
            postalCode: params.postalCode,
            country: params.country,
            companyName: params.companyName,
            nameFull: params.nameFull
        }));
    },

    /**
     * Validate a tax identification number (EIN, VAT, GSTIN, CNPJ, etc.).
     * POST /api/tax/validate
     *
     * Uses the consolidated tax endpoint. The API field names are:
     *   - identityNumber (the tax ID value)
     *   - identityNumberType (EIN, VAT, GST, PAN, ABN, KVK, CVR, BRN, etc.)
     *   - country (ISO 3166-1 alpha-2)
     *
     * @param {object} params
     * @param {string} params.identityNumber     - Tax ID value (required).
     * @param {string} params.country            - ISO country code (required).
     * @param {string} [params.identityNumberType] - Tax ID type (auto-detected from country if omitted).
     * @param {string} [params.entityName]       - Company name for entity verification.
     * @returns {object} Validation result with registration details.
     */
    validateTax: function(params) {
        if (!params.identityNumber || !params.country) {
            return { error: true, message: 'identityNumber and country are required.' };
        }
        return this._post('/api/tax/validate', this._buildPayload({
            identityNumber: params.identityNumber,
            identityNumberType: params.identityNumberType,
            country: params.country,
            entityName: params.entityName
        }));
    },

    /**
     * Validate tax ID format without live authority check.
     * POST /api/tax/format-validate
     *
     * @param {object} params
     * @param {string} params.identityNumber     - Tax ID value (required).
     * @param {string} params.countryIso2        - ISO country code (required).
     * @param {string} params.identityNumberType - Tax ID type (required).
     * @returns {object} Format validation result.
     */
    validateTaxFormat: function(params) {
        if (!params.identityNumber || !params.countryIso2 || !params.identityNumberType) {
            return { error: true, message: 'identityNumber, countryIso2, and identityNumberType are required.' };
        }
        return this._post('/api/tax/format-validate', this._buildPayload({
            identityNumber: params.identityNumber,
            countryIso2: params.countryIso2,
            identityNumberType: params.identityNumberType
        }));
    },

    /**
     * Validate a bank account (routing + account number, IBAN, SWIFT, etc.).
     * POST /api/bankaccount/validate
     *
     * @param {object} params
     * @param {string} params.country            - ISO country code (required).
     * @param {string} [params.accountNumber]    - Bank account number.
     * @param {string} [params.bankCode]         - Routing number (US), sort code (UK), etc.
     * @param {string} [params.swiftCode]        - SWIFT/BIC code.
     * @param {string} [params.iban]             - IBAN (international).
     * @param {string} [params.bankAccountHolder] - Account holder name.
     * @param {string} [params.businessName]     - Business name.
     * @param {string} [params.businessEntityType] - "Individual" or "Business".
     * @param {string} [params.firstName]        - Account holder first name.
     * @param {string} [params.lastName]         - Account holder last name.
     * @returns {object} Validation result with account status.
     */
    validateBankAccount: function(params) {
        if (!params.country) {
            return { error: true, message: 'country is required.' };
        }
        return this._post('/api/bankaccount/validate', this._buildPayload({
            accountNumber: params.accountNumber,
            bankCode: params.bankCode,
            country: params.country,
            swiftCode: params.swiftCode,
            iban: params.iban,
            bankAccountHolder: params.bankAccountHolder,
            businessName: params.businessName,
            businessEntityType: params.businessEntityType,
            firstName: params.firstName,
            lastName: params.lastName,
            bankCurrencyCode: params.bankCurrencyCode,
            bankName: params.bankName,
            entityCountry: params.entityCountry
        }));
    },

    /**
     * Validate a bank account with enhanced global coverage (Pro).
     * POST /api/bankaccount/pro/validate
     *
     * Same parameters as validateBankAccount but with deeper verification.
     *
     * @param {object} params - Same as validateBankAccount.
     * @returns {object} Enhanced validation result.
     */
    validateBankAccountPro: function(params) {
        if (!params.country) {
            return { error: true, message: 'country is required.' };
        }
        return this._post('/api/bankaccount/pro/validate', this._buildPayload({
            accountNumber: params.accountNumber,
            bankCode: params.bankCode,
            country: params.country,
            swiftCode: params.swiftCode,
            iban: params.iban,
            bankAccountHolder: params.bankAccountHolder,
            businessName: params.businessName,
            businessEntityType: params.businessEntityType,
            firstName: params.firstName,
            lastName: params.lastName,
            bankCurrencyCode: params.bankCurrencyCode,
            bankName: params.bankName,
            entityCountry: params.entityCountry
        }));
    },

    /**
     * Validate an IBAN (International Bank Account Number).
     * POST /api/iban/validate
     *
     * @param {object} params
     * @param {string} params.iban              - IBAN (required).
     * @param {string} params.country           - ISO country code (required).
     * @param {string} [params.bankAccountHolder] - Account holder name.
     * @param {string} [params.businessName]    - Business name.
     * @param {string} [params.bankCurrencyCode] - Expected currency.
     * @returns {object} IBAN validation result.
     */
    validateIBAN: function(params) {
        if (!params.iban || !params.country) {
            return { error: true, message: 'iban and country are required.' };
        }
        return this._post('/api/iban/validate', this._buildPayload({
            bankNumberType: 'iban',
            iban: params.iban,
            country: params.country,
            bankAccountHolder: params.bankAccountHolder,
            businessName: params.businessName,
            bankCurrencyCode: params.bankCurrencyCode,
            businessEntityType: params.businessEntityType,
            entityCountry: params.entityCountry
        }));
    },

    /**
     * Validate an email address (deliverability, MX, disposable detection).
     * POST /api/email/validate
     *
     * @param {object} params
     * @param {string} params.emailAddress - Email address (required).
     * @param {string} [params.emailType]  - "personal" or "business".
     * @returns {object} Validation result with deliverability and fraud score.
     */
    validateEmail: function(params) {
        if (!params.emailAddress) {
            return { error: true, message: 'emailAddress is required.' };
        }
        return this._post('/api/email/validate', this._buildPayload({
            emailAddress: params.emailAddress,
            emailType: params.emailType
        }));
    },

    /**
     * Validate a phone number (format, carrier, line type).
     * POST /api/phone/validate
     *
     * @param {object} params
     * @param {string} params.phoneNumber    - Phone number (required).
     * @param {string} params.country        - ISO country code (required).
     * @param {string} [params.phoneExtension] - Extension.
     * @returns {object} Validation result with carrier and line type.
     */
    validatePhone: function(params) {
        if (!params.phoneNumber || !params.country) {
            return { error: true, message: 'phoneNumber and country are required.' };
        }
        return this._post('/api/phone/validate', this._buildPayload({
            phoneNumber: params.phoneNumber,
            phoneExtension: params.phoneExtension,
            country: params.country
        }));
    },

    /**
     * Validate a National Provider Identifier (US healthcare).
     * POST /api/nationalprovideridentifier/validate
     *
     * @param {object} params
     * @param {string} params.npi              - NPI number (required).
     * @param {string} [params.firstName]      - Provider first name.
     * @param {string} [params.lastName]       - Provider last name.
     * @param {string} [params.organizationName] - Organization name.
     * @returns {object} NPI validation with provider details.
     */
    validateNPI: function(params) {
        if (!params.npi) {
            return { error: true, message: 'npi is required.' };
        }
        return this._post('/api/nationalprovideridentifier/validate', this._buildPayload({
            npi: params.npi,
            firstName: params.firstName,
            lastName: params.lastName,
            middleName: params.middleName,
            organizationName: params.organizationName
        }));
    },

    /**
     * Validate a Peppol participant identifier.
     * POST /api/peppol/validate
     *
     * @param {object} params
     * @param {string} params.participantId   - Peppol ID in ICD:identifier format (required).
     * @param {boolean} [params.directoryLookup] - Include directory lookup (default false).
     * @returns {object} Peppol validation with scheme details.
     */
    validatePeppol: function(params) {
        if (!params.participantId) {
            return { error: true, message: 'participantId is required.' };
        }
        return this._post('/api/peppol/validate', this._buildPayload({
            participantId: params.participantId,
            directoryLookup: params.directoryLookup
        }));
    },

    /**
     * Validate a Medpass identifier.
     * POST /api/Medpass/validate
     *
     * @param {object} params
     * @param {string} params.id                - Medpass ID (required).
     * @param {string} params.businessEntityType - "Individual" or "Business" (required).
     * @param {string} [params.companyName]     - Company name.
     * @param {string} [params.taxID]           - Tax ID.
     * @param {string} [params.addressLine1]    - Address.
     * @param {string} [params.city]            - City.
     * @param {string} [params.state]           - State.
     * @param {string} [params.postalCode]      - Postal code.
     * @param {string} [params.country]         - Country.
     * @returns {object} Medpass validation result.
     */
    validateMedpass: function(params) {
        if (!params.id || !params.businessEntityType) {
            return { error: true, message: 'id and businessEntityType are required.' };
        }
        return this._post('/api/Medpass/validate', this._buildPayload({
            id: params.id,
            businessEntityType: params.businessEntityType,
            companyName: params.companyName,
            taxID: params.taxID,
            addressLine1: params.addressLine1,
            addressLine2: params.addressLine2,
            city: params.city,
            state: params.state,
            postalCode: params.postalCode,
            country: params.country
        }));
    },

    /**
     * Validate a certification (diversity, small business, etc.).
     * POST /api/certification/validate
     *
     * @param {object} params
     * @param {string} params.country              - ISO country code (required).
     * @param {string} [params.companyName]        - Company name.
     * @param {string} [params.certificationType]  - Certification type.
     * @param {string} [params.certificationNumber] - Certification number.
     * @param {string} [params.addressLine1]       - Address.
     * @param {string} [params.city]               - City.
     * @param {string} [params.state]              - State.
     * @param {string} [params.zipCode]            - ZIP code.
     * @returns {object} Certification validation result.
     */
    validateCertification: function(params) {
        if (!params.country) {
            return { error: true, message: 'country is required.' };
        }
        return this._post('/api/certification/validate', this._buildPayload({
            companyName: params.companyName,
            addressLine1: params.addressLine1,
            addressLine2: params.addressLine2,
            city: params.city,
            state: params.state,
            zipCode: params.zipCode,
            country: params.country,
            certificationType: params.certificationType,
            certificationGroup: params.certificationGroup,
            certificationNumber: params.certificationNumber
        }));
    },

    /**
     * Validate an Ariba supplier profile.
     * POST /api/aribasupplierprofile/validate
     *
     * @param {object} params
     * @param {string} params.anid - Ariba Network ID (required).
     * @returns {object} Supplier profile validation result.
     */
    validateAribaSupplier: function(params) {
        if (!params.anid) {
            return { error: true, message: 'anid is required.' };
        }
        return this._post('/api/aribasupplierprofile/validate', {
            anid: params.anid
        });
    },

    /**
     * Validate an India identity document (PAN, Aadhaar, GSTIN, etc.).
     * POST /api/inidentity/validate
     *
     * @param {object} params
     * @param {string} params.identityNumber     - Identity number (required).
     * @param {string} params.identityNumberType - PAN, AADHAAR, GST, etc. (required).
     * @param {string} [params.entityName]       - Entity/person name.
     * @param {string} [params.dob]              - Date of birth (for individual verification).
     * @returns {object} India identity validation result.
     */
    validateIndiaIdentity: function(params) {
        if (!params.identityNumber || !params.identityNumberType) {
            return { error: true, message: 'identityNumber and identityNumberType are required.' };
        }
        return this._post('/api/inidentity/validate', this._buildPayload({
            identityNumber: params.identityNumber,
            identityNumberType: params.identityNumberType,
            entityName: params.entityName,
            dob: params.dob
        }));
    },

    // =========================================================================
    // ENRICHMENT & LOOKUP (12 methods)
    // =========================================================================

    /**
     * Look up business registration details.
     * POST /api/businessregistration/lookup
     *
     * @param {object} params
     * @param {string} params.entityName - Legal company name (required).
     * @param {string} params.country    - ISO country code (required).
     * @param {string} [params.state]    - State or province.
     * @param {string} [params.city]     - City.
     * @returns {object} Registration status, legal name, agent, address.
     */
    lookupBusinessRegistration: function(params) {
        if (!params.entityName || !params.country) {
            return { error: true, message: 'entityName and country are required.' };
        }
        return this._post('/api/businessregistration/lookup', this._buildPayload({
            entityName: params.entityName,
            state: params.state,
            city: params.city,
            country: params.country
        }));
    },

    /**
     * Look up business classification (SIC/NAICS codes).
     * POST /api/businessclassification/lookup
     *
     * @param {object} params
     * @param {string} params.companyName - Company name (required).
     * @param {string} params.country     - ISO country code (required).
     * @param {string} params.city        - City (required).
     * @param {string} params.state       - State (required).
     * @param {string} [params.address1]  - Address line 1.
     * @param {string} [params.phone]     - Phone number.
     * @param {string} [params.postalCode] - Postal code.
     * @returns {object} SIC/NAICS codes, industry category.
     */
    lookupBusinessClassification: function(params) {
        if (!params.companyName || !params.country || !params.city || !params.state) {
            return { error: true, message: 'companyName, country, city, and state are required.' };
        }
        return this._post('/api/businessclassification/lookup', this._buildPayload({
            companyName: params.companyName,
            city: params.city,
            state: params.state,
            country: params.country,
            address1: params.address1,
            address2: params.address2,
            phone: params.phone,
            postalCode: params.postalCode
        }));
    },

    /**
     * Look up corporate hierarchy (parent, subsidiaries).
     * POST /api/corporatehierarchy/lookup
     *
     * @param {object} params
     * @param {string} params.companyName  - Company name (required).
     * @param {string} params.addressLine1 - Address (required).
     * @param {string} params.city         - City (required).
     * @param {string} params.state        - State (required).
     * @param {string} params.zipCode      - ZIP code (required).
     * @returns {object} Parent company, subsidiaries, DUNS, revenue.
     */
    lookupCorporateHierarchy: function(params) {
        if (!params.companyName || !params.addressLine1 || !params.city ||
            !params.state || !params.zipCode) {
            return { error: true, message: 'companyName, addressLine1, city, state, and zipCode are required.' };
        }
        return this._post('/api/corporatehierarchy/lookup', this._buildPayload({
            companyName: params.companyName,
            addressLine1: params.addressLine1,
            city: params.city,
            state: params.state,
            zipCode: params.zipCode
        }));
    },

    /**
     * Look up beneficial ownership (UBO).
     * POST /api/beneficialownership/lookup
     *
     * @param {object} params
     * @param {string} params.companyName  - Company name (required).
     * @param {string} params.countryIso2  - ISO country code (required).
     * @param {string} [params.uboThreshold] - Ownership threshold percentage (e.g. "25").
     * @param {string} [params.maxLayers]  - Max corporate layers to traverse.
     * @returns {object} Ultimate beneficial owners, ownership percentages.
     */
    lookupBeneficialOwnership: function(params) {
        if (!params.companyName || !params.countryIso2) {
            return { error: true, message: 'companyName and countryIso2 are required.' };
        }
        return this._post('/api/beneficialownership/lookup', this._buildPayload({
            companyName: params.companyName,
            countryIso2: params.countryIso2,
            uboThreshold: params.uboThreshold,
            maxLayers: params.maxLayers
        }));
    },

    /**
     * Look up a DUNS number.
     * POST /api/duns-number-lookup
     *
     * @param {object} params
     * @param {string} params.dunsNumber - DUNS number (required).
     * @returns {object} Company details, address, revenue, employees.
     */
    lookupDUNS: function(params) {
        if (!params.dunsNumber) {
            return { error: true, message: 'dunsNumber is required.' };
        }
        return this._post('/api/duns-number-lookup', {
            dunsNumber: params.dunsNumber
        });
    },

    /**
     * Look up credit analysis for a company.
     * POST /api/creditanalysis/lookup
     *
     * @param {object} params
     * @param {string} params.companyName  - Company name (required).
     * @param {string} params.addressLine1 - Address (required).
     * @param {string} params.city         - City (required).
     * @param {string} params.state        - State (required).
     * @param {string} params.country      - ISO country code (required).
     * @param {string} [params.dunsNumber] - DUNS number (if available).
     * @param {string} [params.postalCode] - Postal code.
     * @returns {object} Credit score, payment behavior, failure rate.
     */
    lookupCreditAnalysis: function(params) {
        if (!params.companyName || !params.addressLine1 || !params.city ||
            !params.state || !params.country) {
            return { error: true, message: 'companyName, addressLine1, city, state, and country are required.' };
        }
        return this._post('/api/creditanalysis/lookup', this._buildPayload({
            companyName: params.companyName,
            addressLine1: params.addressLine1,
            city: params.city,
            state: params.state,
            postalCode: params.postalCode,
            country: params.country,
            dunsNumber: params.dunsNumber
        }));
    },

    /**
     * Look up certification records (diversity, SBE, etc.).
     * POST /api/certification/lookup
     *
     * @param {object} params
     * @param {string} params.country          - ISO country code (required).
     * @param {string} [params.companyName]    - Company name.
     * @param {string} [params.addressLine1]   - Address.
     * @param {string} [params.city]           - City.
     * @param {string} [params.state]          - State.
     * @param {string} [params.zipCode]        - ZIP code.
     * @returns {object} Certification records.
     */
    lookupCertification: function(params) {
        if (!params.country) {
            return { error: true, message: 'country is required.' };
        }
        return this._post('/api/certification/lookup', this._buildPayload({
            companyName: params.companyName,
            addressLine1: params.addressLine1,
            addressLine2: params.addressLine2,
            city: params.city,
            state: params.state,
            zipCode: params.zipCode,
            country: params.country
        }));
    },

    /**
     * Look up an Ariba supplier profile.
     * POST /api/aribasupplierprofile/lookup
     *
     * @param {object} params
     * @param {string} params.anid - Ariba Network ID (required).
     * @returns {object} Supplier profile details.
     */
    lookupAribaSupplier: function(params) {
        if (!params.anid) {
            return { error: true, message: 'anid is required.' };
        }
        return this._post('/api/aribasupplierprofile/lookup', {
            anid: params.anid
        });
    },

    /**
     * Look up DOT/FMCSA motor carrier information.
     * POST /api/dot/fmcsa/lookup
     *
     * @param {object} params
     * @param {string} params.dotNumber    - DOT number (required).
     * @param {string} [params.entityName] - Carrier name.
     * @returns {object} Safety rating, insurance, inspection history.
     */
    lookupDOTMotorCarrier: function(params) {
        if (!params.dotNumber) {
            return { error: true, message: 'dotNumber is required.' };
        }
        return this._post('/api/dot/fmcsa/lookup', this._buildPayload({
            dotNumber: params.dotNumber,
            entityName: params.entityName
        }));
    },

    /**
     * Look up ESG (Environmental, Social, Governance) scores.
     * POST /api/esg/Scores
     *
     * @param {object} params
     * @param {string} [params.companyName] - Company name.
     * @param {number} [params.esgId]       - ESG company ID (from searchESGCompany).
     * @returns {object} Environmental, social, governance scores.
     */
    lookupESGScores: function(params) {
        if (!params.companyName && !params.esgId) {
            return { error: true, message: 'companyName or esgId is required.' };
        }
        return this._post('/api/esg/Scores', this._buildPayload({
            companyName: params.companyName,
            esgId: params.esgId
        }));
    },

    /**
     * Search for an ESG company by name.
     * GET /api/esg/CompanySearch
     *
     * @param {object} params
     * @param {string} params.companyName - Company name (required).
     * @param {string} [params.country]   - Filter by country.
     * @param {string} [params.domain]    - Filter by domain.
     * @returns {object} Matching companies with ESG IDs.
     */
    searchESGCompany: function(params) {
        if (!params.companyName) {
            return { error: true, message: 'companyName is required.' };
        }
        var qs = 'companyName=' + encodeURIComponent(params.companyName);
        if (params.country) qs += '&country=' + encodeURIComponent(params.country);
        if (params.domain) qs += '&domain=' + encodeURIComponent(params.domain);
        return this._get('/api/esg/CompanySearch?' + qs);
    },

    /**
     * Look up company hierarchy by identifier.
     * POST /api/company/hierarchy/lookup
     *
     * @param {object} params
     * @param {string} params.identifier     - Company identifier (required).
     * @param {string} params.identifierType - Type: "DUNS", "TaxId", etc. (required).
     * @param {string} [params.country]      - ISO country code.
     * @returns {object} Corporate hierarchy tree.
     */
    lookupHierarchy: function(params) {
        if (!params.identifier || !params.identifierType) {
            return { error: true, message: 'identifier and identifierType are required.' };
        }
        return this._post('/api/company/hierarchy/lookup', this._buildPayload({
            identifier: params.identifier,
            identifierType: params.identifierType,
            country: params.country
        }));
    },

    // =========================================================================
    // RISK & COMPLIANCE (8 methods)
    // =========================================================================

    /**
     * Screen an entity against global sanctions/prohibited party lists.
     * POST /api/prohibited/lookup
     *
     * Screens against OFAC, EU, UN, UK HMT, INTERPOL, FBI, and other lists.
     *
     * @param {object} params
     * @param {string} params.companyName          - Entity name (required).
     * @param {string} [params.firstName]          - First name (for individuals).
     * @param {string} [params.lastName]           - Last name (for individuals).
     * @param {string} [params.country]            - ISO country code.
     * @param {string} [params.addressLine1]       - Address for match refinement.
     * @param {string} [params.city]               - City.
     * @param {string} [params.state]              - State.
     * @param {string} [params.postalCode]         - Postal code.
     * @param {string} [params.identityNumber]     - Tax/ID number.
     * @param {string} [params.businessEntityType] - "Individual" or "Organization".
     * @param {number} [params.threshold]          - Match confidence threshold (0-100).
     * @returns {object} Match results with list sources and confidence scores.
     */
    screenSanctions: function(params) {
        if (!params.companyName) {
            return { error: true, message: 'companyName is required.' };
        }
        return this._post('/api/prohibited/lookup', this._buildPayload({
            companyName: params.companyName,
            firstName: params.firstName,
            middleName: params.middleName,
            lastName: params.lastName,
            country: params.country,
            addressLine1: params.addressLine1,
            addressLine2: params.addressLine2,
            city: params.city,
            state: params.state,
            postalCode: params.postalCode,
            identityNumber: params.identityNumber,
            businessEntityType: params.businessEntityType,
            threshold: params.threshold,
            prohibitedLookupType: params.prohibitedLookupType
        }));
    },

    /**
     * Screen a person as a Politically Exposed Person (PEP).
     * POST /api/pep/lookup
     *
     * @param {object} params
     * @param {string} params.name    - Full name (required).
     * @param {string} params.country - ISO country code (required).
     * @returns {object} PEP match results with political role, risk level.
     */
    screenPEP: function(params) {
        if (!params.name || !params.country) {
            return { error: true, message: 'name and country are required.' };
        }
        return this._post('/api/pep/lookup', {
            name: params.name,
            country: params.country
        });
    },

    /**
     * Check for disqualified directors.
     * POST /api/disqualifieddirectors/validate
     *
     * @param {object} params
     * @param {string} params.country      - ISO country code (required, primarily GB, AU, NZ).
     * @param {string} [params.firstName]  - Director first name.
     * @param {string} [params.middleName] - Director middle name.
     * @param {string} [params.lastName]   - Director last name.
     * @returns {object} Disqualification status and details.
     */
    checkDisqualifiedDirectors: function(params) {
        if (!params.country) {
            return { error: true, message: 'country is required.' };
        }
        return this._post('/api/disqualifieddirectors/validate', this._buildPayload({
            firstName: params.firstName,
            middleName: params.middleName,
            lastName: params.lastName,
            country: params.country
        }));
    },

    /**
     * Assess entity risk (fraud indicators, adverse media).
     * POST /api/entity/fraud/lookup
     *
     * @param {object} params
     * @param {string} params.companyName          - Company name (required).
     * @param {string} [params.businessEntityType] - Entity type.
     * @param {string} [params.countryOfIncorporation] - Country.
     * @param {string} [params.stateOfIncorporation]   - State.
     * @returns {object} Risk score, risk categories, adverse media indicators.
     */
    assessEntityRisk: function(params) {
        if (!params.companyName) {
            return { error: true, message: 'companyName is required.' };
        }
        return this._post('/api/entity/fraud/lookup', this._buildPayload({
            companyName: params.companyName,
            businessEntityType: params.businessEntityType,
            countryOfIncorporation: params.countryOfIncorporation,
            stateOfIncorporation: params.stateOfIncorporation
        }));
    },

    /**
     * Check healthcare provider exclusion (OIG/GSA).
     * POST /api/providerexclusion/validate
     *
     * @param {object} params
     * @param {string} [params.lastName]         - Provider last name.
     * @param {string} [params.firstName]        - Provider first name.
     * @param {string} [params.entityName]       - Organization name.
     * @param {string} [params.state]            - State.
     * @param {string} [params.zipCode]          - ZIP code.
     * @param {string} [params.healthCareType]   - Provider type.
     * @returns {object} Exclusion status and details.
     */
    checkProviderExclusion: function(params) {
        return this._post('/api/providerexclusion/validate', this._buildPayload({
            lastName: params.lastName,
            firstName: params.firstName,
            entityName: params.entityName,
            address: params.address,
            city: params.city,
            state: params.state,
            zipCode: params.zipCode,
            healthCareType: params.healthCareType
        }));
    },

    /**
     * Look up healthcare provider exclusion records.
     * POST /api/providerexclusion/lookup
     *
     * @param {object} params - Same as checkProviderExclusion.
     * @returns {object} Detailed exclusion records.
     */
    lookupProviderExclusion: function(params) {
        return this._post('/api/providerexclusion/lookup', this._buildPayload({
            lastName: params.lastName,
            firstName: params.firstName,
            entityName: params.entityName,
            address: params.address,
            city: params.city,
            state: params.state,
            zipCode: params.zipCode,
            healthCareType: params.healthCareType
        }));
    },

    /**
     * Check EPA criminal prosecution records.
     * POST /api/criminalprosecution/validate
     *
     * @param {object} params
     * @param {string} params.name        - Entity or person name (required).
     * @param {string} [params.state]     - State.
     * @param {string} [params.fiscalYear] - Fiscal year filter.
     * @returns {object} EPA prosecution status.
     */
    checkEPAProsecution: function(params) {
        if (!params.name) {
            return { error: true, message: 'name is required.' };
        }
        return this._post('/api/criminalprosecution/validate', this._buildPayload({
            name: params.name,
            state: params.state,
            fiscalYear: params.fiscalYear
        }));
    },

    /**
     * Look up EPA criminal prosecution records.
     * POST /api/criminalprosecution/lookup
     *
     * @param {object} params - Same as checkEPAProsecution.
     * @returns {object} Detailed prosecution records.
     */
    lookupEPAProsecution: function(params) {
        if (!params.name) {
            return { error: true, message: 'name is required.' };
        }
        return this._post('/api/criminalprosecution/lookup', this._buildPayload({
            name: params.name,
            state: params.state,
            fiscalYear: params.fiscalYear
        }));
    },

    // =========================================================================
    // FINANCIAL & ANALYSIS (3 methods)
    // =========================================================================

    /**
     * Analyze payment terms optimization.
     * POST /api/paymentterms/validate
     *
     * @param {object} params
     * @param {string} [params.vendorName]    - Vendor name.
     * @param {string} [params.country]       - ISO country code.
     * @param {number} [params.currentPayTerm] - Current payment terms (days).
     * @param {number} [params.annualSpend]   - Annual spend amount.
     * @param {number} [params.avgDaysPay]    - Average days to pay.
     * @param {number} [params.savingsRate]   - Target savings rate.
     * @returns {object} Payment terms analysis and recommendations.
     */
    analyzePaymentTerms: function(params) {
        return this._post('/api/paymentterms/validate', this._buildPayload({
            vendorName: params.vendorName,
            country: params.country,
            currentPayTerm: params.currentPayTerm,
            annualSpend: params.annualSpend,
            avgDaysPay: params.avgDaysPay,
            savingsRate: params.savingsRate,
            threshold: params.threshold
        }));
    },

    /**
     * Get currency exchange rates.
     * POST /api/currency/exchange-rates/{baseCurrency}
     *
     * @param {object} params
     * @param {string} params.baseCurrency - Base currency code, e.g. "USD" (required).
     * @returns {object} Exchange rates from the base currency.
     */
    lookupExchangeRates: function(params) {
        if (!params.baseCurrency) {
            return { error: true, message: 'baseCurrency is required.' };
        }
        return this._post('/api/currency/exchange-rates/' +
            encodeURIComponent(params.baseCurrency), {});
    },

    /**
     * Check IP address quality (proxy, VPN, fraud detection).
     * POST /api/ipquality/validate
     *
     * @param {object} params
     * @param {string} params.ipAddress   - IP address (required).
     * @param {string} [params.userAgent] - Browser user agent string.
     * @returns {object} Proxy/VPN detection, fraud score, geolocation.
     */
    checkIPQuality: function(params) {
        if (!params.ipAddress) {
            return { error: true, message: 'ipAddress is required.' };
        }
        return this._post('/api/ipquality/validate', this._buildPayload({
            ipAddress: params.ipAddress,
            userAgent: params.userAgent
        }));
    },

    // =========================================================================
    // UTILITY (4 methods)
    // =========================================================================

    /**
     * Identify probable gender from a first name.
     * POST /api/genderize/identifygender
     *
     * @param {object} params
     * @param {string} params.name      - First name (required).
     * @param {string} [params.country] - ISO country code for locale-specific prediction.
     * @returns {object} Predicted gender, probability, sample count.
     */
    identifyGender: function(params) {
        if (!params.name) {
            return { error: true, message: 'name is required.' };
        }
        return this._post('/api/genderize/identifygender', this._buildPayload({
            name: params.name,
            country: params.country
        }));
    },

    /**
     * Get a domain security report (SSL, DNSSEC, vulnerabilities).
     * POST /api/itsecurity/domainreport
     *
     * @param {object} params
     * @param {string} params.domain - Domain name (required).
     * @returns {object} Security rating, SSL status, threat intelligence.
     */
    lookupDomainSecurity: function(params) {
        if (!params.domain) {
            return { error: true, message: 'domain is required.' };
        }
        return this._post('/api/itsecurity/domainreport', {
            domain: params.domain
        });
    },

    /**
     * Get supported tax ID formats by country.
     * GET /api/tax/format-validate/countries
     *
     * @returns {object} Map of country codes to supported tax ID types.
     */
    getSupportedTaxFormats: function() {
        return this._get('/api/tax/format-validate/countries');
    },

    /**
     * Get supported Peppol identifier schemes.
     * GET /api/peppol/schemes
     *
     * @returns {object} List of Peppol ICD schemes.
     */
    getPeppolSchemes: function() {
        return this._get('/api/peppol/schemes');
    },

    // =========================================================================
    // ServiceNow Field Mapping Helpers
    // =========================================================================

    /**
     * Map a core_company (vendor) GlideRecord to QubitOn address validation params.
     *
     * @param {GlideRecord} gr - A core_company GlideRecord.
     * @returns {object} Params ready for validateAddress().
     */
    mapVendorAddress: function(gr) {
        return {
            addressLine1: gr.getValue('street') || '',
            city: gr.getValue('city') || '',
            state: gr.getValue('state') || '',
            postalCode: gr.getValue('zip') || '',
            country: gr.getValue('country') || '',
            companyName: gr.getValue('name') || ''
        };
    },

    /**
     * Map a core_company (vendor) GlideRecord to QubitOn tax validation params.
     * Requires custom field u_tax_id and optionally u_tax_id_type on core_company.
     *
     * @param {GlideRecord} gr - A core_company GlideRecord.
     * @returns {object} Params ready for validateTax().
     */
    mapVendorTax: function(gr) {
        return {
            identityNumber: gr.getValue('u_tax_id') || '',
            identityNumberType: gr.getValue('u_tax_id_type') || '',
            country: gr.getValue('country') || '',
            entityName: gr.getValue('name') || ''
        };
    },

    /**
     * Map a core_company (vendor) GlideRecord to QubitOn sanctions screening params.
     *
     * @param {GlideRecord} gr - A core_company GlideRecord.
     * @returns {object} Params ready for screenSanctions().
     */
    mapVendorSanctions: function(gr) {
        return {
            companyName: gr.getValue('name') || '',
            country: gr.getValue('country') || '',
            addressLine1: gr.getValue('street') || '',
            city: gr.getValue('city') || '',
            state: gr.getValue('state') || '',
            postalCode: gr.getValue('zip') || ''
        };
    },

    // =========================================================================
    // AJAX-callable wrappers (for client-side GlideAjax calls)
    // =========================================================================

    /**
     * Safely parse AJAX params and call a method.
     * @param {function} method - Bound method to call with parsed params.
     * @returns {string} JSON-stringified result.
     */
    _ajaxCall: function(method) {
        try {
            var params = JSON.parse(this.getParameter('sysparm_params'));
        } catch (e) {
            return JSON.stringify({ error: true, message: 'Invalid JSON in sysparm_params.' });
        }
        return JSON.stringify(method.call(this, params));
    },

    /** AJAX wrapper for validateAddress. */
    ajaxValidateAddress: function() {
        return this._ajaxCall(this.validateAddress);
    },

    /** AJAX wrapper for validateTax. */
    ajaxValidateTax: function() {
        return this._ajaxCall(this.validateTax);
    },

    /** AJAX wrapper for validateEmail. */
    ajaxValidateEmail: function() {
        return this._ajaxCall(this.validateEmail);
    },

    /** AJAX wrapper for validatePhone. */
    ajaxValidatePhone: function() {
        return this._ajaxCall(this.validatePhone);
    },

    /** AJAX wrapper for screenSanctions. */
    ajaxScreenSanctions: function() {
        return this._ajaxCall(this.screenSanctions);
    },

    /** AJAX wrapper for validateBankAccount. */
    ajaxValidateBankAccount: function() {
        return this._ajaxCall(this.validateBankAccount);
    },

    type: 'QubitOnAPI'
});
