// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

interface IDataProvenance {
    enum DataStatus { Active, Restricted, Deleted }

    struct TransformationLink {
        bytes32 newDataHash;
        string description;
    }

    struct DataRecord {
        bytes32 dataHash;
        address owner;
        uint256 timestamp;
        string dataType;
        bytes32 storageRef;
        TransformationLink[] transformationLinks;
        address[] accessors;
        DataStatus status;
    }

    event DataRegistered(bytes32 indexed dataHash, address indexed owner, string dataType);
    event StorageRefLinked(bytes32 indexed dataHash, bytes32 indexed storageRef);
    event DataTransformed(bytes32 indexed originalDataHash, bytes32 indexed newDataHash, string transformation);
    event DataMerged(bytes32 indexed newDataHash, bytes32[] sourceDataHashes, string transformation);
    event DataAccessed(bytes32 indexed dataHash, address indexed accessor);
    event DataStatusChanged(bytes32 indexed dataHash, DataStatus oldStatus, DataStatus newStatus);
    event DataOwnershipTransferred(bytes32 indexed dataHash, address indexed previousOwner, address indexed newOwner);

    function registerData(bytes32 _dataHash, string memory _dataType) external;
    function registerData(bytes32 _dataHash, string memory _dataType, bytes32 _storageRef) external;
    function setDelegate(address _delegate, bool _authorized) external;
    function isAuthorizedDelegate(address _owner, address _delegate) external view returns (bool);
    function registerDataFor(bytes32 _dataHash, string memory _dataType, address _actualOwner) external;
    function registerDataFor(bytes32 _dataHash, string memory _dataType, address _actualOwner, bytes32 _storageRef) external;
    function recordTransformation(bytes32 _originalDataHash, bytes32 _newDataHash, string memory _transformation) external;
    function recordMergeTransformation(bytes32[] memory _sourceDataHashes, bytes32 _newDataHash, string memory _transformation, string memory _newDataType) external;
    function recordAccess(bytes32 _dataHash) external;
    function setDataStatus(bytes32 _dataHash, DataStatus _newStatus) external;
    function transferDataOwnership(bytes32 _dataHash, address _newOwner) external;
    function getDataRecord(bytes32 _dataHash) external view returns (DataRecord memory);
    function getDataHashByStorageRef(bytes32 _storageRef) external view returns (bytes32);
    function setStorageRef(bytes32 _dataHash, bytes32 _storageRef) external;
    function getTransformationLinks(bytes32 _dataHash) external view returns (TransformationLink[] memory);
    function getChildHashes(bytes32 _dataHash) external view returns (bytes32[] memory);
    function getTransformationParents(bytes32 _dataHash) external view returns (bytes32[] memory);
    function getUserDataRecords(address _user) external view returns (bytes32[] memory);
    function hasAddressAccessed(bytes32 _dataHash, address _accessor) external view returns (bool);
}
