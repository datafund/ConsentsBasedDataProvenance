// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import "./ConsentReceipt.sol";
import "./DataProvenance.sol";

contract IntegratedConsentProvenanceSystem {
    ConsentReceipt public consentContract;
    DataProvenance public provenanceContract;

    // Track which consent was used for each data operation
    mapping(bytes32 => string) public dataConsentPurpose;

    // Track data registered by each user through this contract
    mapping(address => bytes32[]) private userRegisteredData;

    // The account that registered each hash through this contract (the actual owner for a delegated registration)
    mapping(bytes32 => address) public dataRegistrant;

    event DataRegisteredWithConsent(
        bytes32 indexed dataHash,
        address indexed owner,
        string dataType,
        string consentPurpose
    );
    event DelegatedDataRegistered(
        bytes32 indexed dataHash,
        address indexed actualOwner,
        address indexed delegate,
        string dataType,
        string consentPurpose
    );
    event DataAccessedWithConsent(
        bytes32 indexed dataHash,
        address indexed accessor,
        string consentPurpose
    );
    event DataTransformedWithConsent(
        bytes32 indexed originalDataHash,
        bytes32 indexed newDataHash,
        string transformation,
        string consentPurpose
    );
    event DataMergedWithConsent(
        bytes32 indexed newDataHash,
        bytes32[] sourceDataHashes,
        string transformation,
        string consentPurpose
    );
    event ConsentRevokedWithDataRestriction(
        address indexed user,
        uint256 consentIndex,
        uint256 restrictedDataCount,
        uint256 unrestrictedDataCount
    );

    /// @notice Constructor with validation
    /// @param _consentContractAddress Address of ConsentReceipt contract
    /// @param _provenanceContractAddress Address of DataProvenance contract
    constructor(address _consentContractAddress, address _provenanceContractAddress) {
        require(_consentContractAddress != address(0), "Invalid consent contract address");
        require(_provenanceContractAddress != address(0), "Invalid provenance contract address");
        consentContract = ConsentReceipt(_consentContractAddress);
        provenanceContract = DataProvenance(_provenanceContractAddress);
    }

    /// @notice Register data with consent verification
    /// @param _dataHash Hash of data to register
    /// @param _dataType Type of data
    /// @param _consentPurpose Purpose that must have valid consent
    function registerDataWithConsent(
        bytes32 _dataHash,
        string memory _dataType,
        string memory _consentPurpose
    ) public {
        require(
            consentContract.getConsentStatus(msg.sender, _consentPurpose),
            "No valid consent for this purpose"
        );

        provenanceContract.registerData(_dataHash, _dataType);
        dataConsentPurpose[_dataHash] = _consentPurpose;
        dataRegistrant[_dataHash] = msg.sender;
        userRegisteredData[msg.sender].push(_dataHash);

        emit DataRegisteredWithConsent(_dataHash, msg.sender, _dataType, _consentPurpose);
    }

    /// @notice Register data with consent verification and a storage reference
    /// @param _dataHash Hash of data to register
    /// @param _dataType Type of data
    /// @param _consentPurpose Purpose that must have valid consent
    /// @param _storageRef Reference to where the data is stored (e.g. Swarm hash)
    function registerDataWithConsent(
        bytes32 _dataHash,
        string memory _dataType,
        string memory _consentPurpose,
        bytes32 _storageRef
    ) public {
        require(
            consentContract.getConsentStatus(msg.sender, _consentPurpose),
            "No valid consent for this purpose"
        );

        provenanceContract.registerData(_dataHash, _dataType, _storageRef);
        dataConsentPurpose[_dataHash] = _consentPurpose;
        dataRegistrant[_dataHash] = msg.sender;
        userRegisteredData[msg.sender].push(_dataHash);

        emit DataRegisteredWithConsent(_dataHash, msg.sender, _dataType, _consentPurpose);
    }

    /// @notice Register data on behalf of another user (delegated registration)
    /// @param _dataHash Hash of data to register
    /// @param _dataType Type of data
    /// @param _consentPurpose Purpose that must have valid consent
    /// @param _actualOwner The actual owner of the data
    function registerDataForWithConsent(
        bytes32 _dataHash,
        string memory _dataType,
        string memory _consentPurpose,
        address _actualOwner
    ) public {
        // Verify delegate is authorized by the actual owner
        require(
            provenanceContract.isAuthorizedDelegate(_actualOwner, msg.sender),
            "Not authorized delegate"
        );

        // Verify the actual owner has valid consent
        require(
            consentContract.getConsentStatus(_actualOwner, _consentPurpose),
            "Owner has no valid consent for this purpose"
        );

        provenanceContract.registerDataFor(_dataHash, _dataType, _actualOwner);
        dataConsentPurpose[_dataHash] = _consentPurpose;
        dataRegistrant[_dataHash] = _actualOwner;
        userRegisteredData[_actualOwner].push(_dataHash);

        emit DelegatedDataRegistered(_dataHash, _actualOwner, msg.sender, _dataType, _consentPurpose);
    }

    /// @notice Register data on behalf of another user with a storage reference
    /// @param _dataHash Hash of data to register
    /// @param _dataType Type of data
    /// @param _consentPurpose Purpose that must have valid consent
    /// @param _actualOwner The actual owner of the data
    /// @param _storageRef Reference to where the data is stored (e.g. Swarm hash)
    function registerDataForWithConsent(
        bytes32 _dataHash,
        string memory _dataType,
        string memory _consentPurpose,
        address _actualOwner,
        bytes32 _storageRef
    ) public {
        // Verify delegate is authorized by the actual owner
        require(
            provenanceContract.isAuthorizedDelegate(_actualOwner, msg.sender),
            "Not authorized delegate"
        );

        // Verify the actual owner has valid consent
        require(
            consentContract.getConsentStatus(_actualOwner, _consentPurpose),
            "Owner has no valid consent for this purpose"
        );

        provenanceContract.registerDataFor(_dataHash, _dataType, _actualOwner, _storageRef);
        dataConsentPurpose[_dataHash] = _consentPurpose;
        dataRegistrant[_dataHash] = _actualOwner;
        userRegisteredData[_actualOwner].push(_dataHash);

        emit DelegatedDataRegistered(_dataHash, _actualOwner, msg.sender, _dataType, _consentPurpose);
    }

    /// @notice Access data with consent verification
    /// @dev Checks the registrant's consent for the purpose stored with the record, not the caller's.
    ///      The registry's accessor list records this contract; the event names the real caller.
    /// @param _dataHash Hash of data to access
    /// @param _consentPurpose Must be the purpose stored with the record
    function accessDataWithConsent(bytes32 _dataHash, string memory _consentPurpose) public {
        require(
            keccak256(bytes(_consentPurpose)) == keccak256(bytes(dataConsentPurpose[_dataHash])) &&
                isDataAccessAllowed(msg.sender, _dataHash),
            "No valid consent for this purpose"
        );

        provenanceContract.recordAccess(_dataHash);
        emit DataAccessedWithConsent(_dataHash, msg.sender, _consentPurpose);
    }

    /// @notice Transform data with consent verification
    /// @dev Only the registrant of the original may call, while it consents to the original's stored purpose
    /// @param _originalDataHash Hash of original data
    /// @param _newDataHash Hash of transformed data
    /// @param _transformation Transformation description
    /// @param _consentPurpose Purpose that must have valid consent
    function transformDataWithConsent(
        bytes32 _originalDataHash,
        bytes32 _newDataHash,
        string memory _transformation,
        string memory _consentPurpose
    ) public {
        require(
            consentContract.getConsentStatus(msg.sender, _consentPurpose),
            "No valid consent for this purpose"
        );

        _requireRegistrantConsent(_originalDataHash);

        provenanceContract.recordTransformation(_originalDataHash, _newDataHash, _transformation);
        dataConsentPurpose[_newDataHash] = _consentPurpose;
        dataRegistrant[_newDataHash] = msg.sender;
        userRegisteredData[msg.sender].push(_newDataHash);

        emit DataTransformedWithConsent(
            _originalDataHash,
            _newDataHash,
            _transformation,
            _consentPurpose
        );
    }

    /// @notice Merge multiple data sources with consent verification
    /// @dev The caller must be the registrant of every source and consent to each source's stored purpose
    /// @param _sourceDataHashes Array of source data hashes
    /// @param _newDataHash Hash of the merged output data
    /// @param _transformation Description of the merge transformation
    /// @param _newDataType Data type for the merged output
    /// @param _consentPurpose Purpose that must have valid consent
    function mergeDataWithConsent(
        bytes32[] memory _sourceDataHashes,
        bytes32 _newDataHash,
        string memory _transformation,
        string memory _newDataType,
        string memory _consentPurpose
    ) public {
        require(
            consentContract.getConsentStatus(msg.sender, _consentPurpose),
            "No valid consent for this purpose"
        );

        for (uint256 i = 0; i < _sourceDataHashes.length; i++) {
            _requireRegistrantConsent(_sourceDataHashes[i]);
        }

        provenanceContract.recordMergeTransformation(_sourceDataHashes, _newDataHash, _transformation, _newDataType);
        dataConsentPurpose[_newDataHash] = _consentPurpose;
        dataRegistrant[_newDataHash] = msg.sender;
        userRegisteredData[msg.sender].push(_newDataHash);

        emit DataMergedWithConsent(
            _newDataHash,
            _sourceDataHashes,
            _transformation,
            _consentPurpose
        );
    }

    /// @notice Propose the registrant as registry owner of its record (step 1 of 2)
    /// @dev The registrant completes it with acceptDataOwnershipTransfer in DataProvenance.
    ///      Only an Active record this contract owns in the registry can be proposed.
    /// @param _dataHash Hash of data registered by the caller through this contract
    function proposeOwnershipToRegistrant(bytes32 _dataHash) public {
        require(dataRegistrant[_dataHash] == msg.sender, "Not the registrant");
        provenanceContract.proposeDataOwnershipTransfer(_dataHash, msg.sender);
    }

    /// @dev The caller must be the registrant of the record and still consent to its stored purpose
    function _requireRegistrantConsent(bytes32 _dataHash) private view {
        require(dataRegistrant[_dataHash] == msg.sender, "Not the registrant");
        require(
            consentContract.getConsentStatus(msg.sender, dataConsentPurpose[_dataHash]),
            "No valid consent for the record's purpose"
        );
    }

    /// @notice Revoke consent - user must call ConsentReceipt directly
    /// @dev This function is removed as it was a security vulnerability.
    ///      Users should call consentContract.revokeConsent() directly.
    ///      Data invalidation must be handled separately by the data owner.

    /// @notice Restrict data associated with a purpose after consent revocation
    /// @dev Call this after revoking consent. Walks the caller's whole list; for a long list use
    ///      restrictDataForPurposePaged. See that function for what is counted.
    /// @param _consentPurpose The purpose whose data should be restricted
    function restrictDataForPurpose(string memory _consentPurpose) public {
        restrictDataForPurposePaged(_consentPurpose, 0, userRegisteredData[msg.sender].length);
    }

    /// @notice Restrict the caller's records under a purpose, one page of its list at a time
    /// @dev Only Active records under the purpose are considered. Each is restricted if this
    ///      contract owns it in the registry and counted as restricted; otherwise (for example a
    ///      delegated registration, owned by the user) it stays Active and is counted as
    ///      unrestricted. Records already Restricted or Deleted are left as they are and not counted.
    /// @param _consentPurpose The purpose whose data should be restricted
    /// @param _offset First index in the caller's list (getUserRegisteredData)
    /// @param _limit Maximum number of list entries to visit
    function restrictDataForPurposePaged(string memory _consentPurpose, uint256 _offset, uint256 _limit) public {
        // Verify user doesn't have valid consent anymore (they revoked it)
        require(
            !consentContract.getConsentStatus(msg.sender, _consentPurpose),
            "Consent still valid"
        );

        bytes32[] storage userDataHashes = userRegisteredData[msg.sender];
        uint256 end = userDataHashes.length;
        if (_offset < end && _limit < end - _offset) {
            end = _offset + _limit;
        }
        bytes32 purposeHash = keccak256(bytes(_consentPurpose));
        uint256 restrictedCount = 0;
        uint256 unrestrictedCount = 0;

        for (uint256 i = _offset; i < end; i++) {
            bytes32 dataHash = userDataHashes[i];
            if (keccak256(bytes(dataConsentPurpose[dataHash])) != purposeHash) {
                continue;
            }
            (, address owner, , , , DataProvenance.DataStatus status) = provenanceContract.dataRecords(dataHash);
            if (status != DataProvenance.DataStatus.Active) {
                continue;
            }
            if (owner != address(this)) {
                unrestrictedCount++;
                continue;
            }
            try provenanceContract.setDataStatus(dataHash, DataProvenance.DataStatus.Restricted) {
                restrictedCount++;
            } catch {
                unrestrictedCount++;
            }
        }

        emit ConsentRevokedWithDataRestriction(msg.sender, 0, restrictedCount, unrestrictedCount);
    }

    /// @notice Get the number of data hashes the user registered through this contract
    /// @param _user User address
    /// @return uint256 Length of getUserRegisteredData(_user)
    function getUserRegisteredDataCount(address _user) public view returns (uint256) {
        return userRegisteredData[_user].length;
    }

    /// @notice Get user's registered data hashes through this contract
    /// @param _user User address
    /// @return bytes32[] Array of data hashes
    function getUserRegisteredData(address _user) public view returns (bytes32[] memory) {
        return userRegisteredData[_user];
    }

    /// @notice Get the consent purpose associated with data
    /// @param _dataHash Hash of data
    /// @return string The consent purpose
    function getDataConsentPurpose(bytes32 _dataHash) public view returns (string memory) {
        return dataConsentPurpose[_dataHash];
    }

    /// @notice Check if consent-checked access to data is allowed
    /// @dev The answer comes from the record's registrant, its registry status (Active) and the
    ///      registrant's consent for the stored purpose; the caller's own consent does not count.
    /// @param _user Caller asking for access (does not change the answer)
    /// @param _dataHash Data hash
    /// @return bool True if access allowed
    function isDataAccessAllowed(address _user, bytes32 _dataHash) public view returns (bool) {
        _user;
        address registrant = dataRegistrant[_dataHash];
        if (registrant == address(0)) {
            return false;
        }
        (, , , , , DataProvenance.DataStatus status) = provenanceContract.dataRecords(_dataHash);
        if (status != DataProvenance.DataStatus.Active) {
            return false;
        }
        return consentContract.getConsentStatus(registrant, dataConsentPurpose[_dataHash]);
    }
}
